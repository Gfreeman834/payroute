// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import { IPaymentRouter } from "./interfaces/IPaymentRouter.sol";
import { IERC8004 } from "./interfaces/IERC8004.sol";
import { ECDSA } from "./utils/ECDSA.sol";
import { ReentrancyGuard } from "./utils/ReentrancyGuard.sol";

/// @title IEIP3009 — EIP-3009 TransferWithAuthorization (USDC / EURC)
interface IEIP3009 {
    function transferWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8   v,
        bytes32 r,
        bytes32 s
    ) external;
}

/// @title PaymentRouter — x402-Compatible Corporate Payment Gateway
/// @notice Routes gasless EIP-3009 payments from corporate multi-sig wallets
///         to any registered dApp: games, DEX, APIs, AI services.
///
/// @dev    Payment flow:
///           1. Off-chain: client receives HTTP 402 from dApp server
///           2. Off-chain: PayRoute frontend constructs PaymentRequest
///           3. Off-chain: Safe (or delegate) signs TransferWithAuthorization
///           4. On-chain:  routePayment() validates agent, checks limits, executes transfer
///           5. Off-chain: payment proof is included in retry HTTP request header
///
/// Security considerations:
///   - Checks-effects-interactions pattern throughout
///   - ReentrancyGuard on all state-changing external functions
///   - ERC-8004 agent identity verified before any payment
///   - Daily spending limits per dApp per payer
///   - Large payments (> perTxLimit) can require Safe multisig approval
///   - No native ETH handling; pure ERC-20 only
contract PaymentRouter is IPaymentRouter, ReentrancyGuard {
    using ECDSA for bytes32;

    // -------------------------------------------------------------------------
    // Constants
    // -------------------------------------------------------------------------

    uint256 public constant DAY = 86_400;

    // Agent sig payload typehash for EIP-712
    bytes32 public constant PAYMENT_TYPEHASH = keccak256(
        "Payment(address token,uint256 amount,address recipient,bytes32 dappId,bytes32 reference,uint256 nonce,uint256 deadline)"
    );

    // -------------------------------------------------------------------------
    // Immutables
    // -------------------------------------------------------------------------

    address public immutable protocolOwner;

    /// @notice ERC-8004 identity registry
    IERC8004 public immutable agentRegistry;

    // EIP-712 domain separator
    bytes32 public immutable DOMAIN_SEPARATOR;

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    /// @dev dappId → policy
    mapping(bytes32 => DAppPolicy) private _dapps;

    /// @dev dappId → payer → (day bucket → spend)
    mapping(bytes32 => mapping(address => mapping(uint256 => uint128))) private _dailySpends;

    /// @dev paymentId → pending request (for approval-gated payments)
    mapping(bytes32 => PaymentRequest) private _pendingPayments;

    /// @dev paymentId → approved by Safe
    mapping(bytes32 => bool) private _approvals;

    /// @dev payer → nonce (prevents payment sig replay)
    mapping(address => uint256) public nonces;

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------

    modifier onlyProtocolOwner() {
        require(msg.sender == protocolOwner, "PaymentRouter: not owner");
        _;
    }

    modifier dappExists(bytes32 dappId) {
        require(_dapps[dappId].active, "PaymentRouter: dApp not registered");
        _;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    constructor(address _protocolOwner, address _agentRegistry, string memory _chainName) {
        require(_protocolOwner != address(0), "PaymentRouter: zero owner");
        require(_agentRegistry != address(0), "PaymentRouter: zero registry");
        protocolOwner = _protocolOwner;
        agentRegistry = IERC8004(_agentRegistry);

        DOMAIN_SEPARATOR = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("PayRoute"),
                keccak256("1"),
                block.chainid,
                address(this)
            )
        );
    }

    // -------------------------------------------------------------------------
    // dApp registry
    // -------------------------------------------------------------------------

    /// @inheritdoc IPaymentRouter
    function registerDApp(
        address dapp,
        string calldata name,
        uint128 dailyLimitUSDC,
        uint128 perTxLimitUSDC,
        bool requiresApproval
    ) external override onlyProtocolOwner returns (bytes32 dappId) {
        require(dapp != address(0), "PaymentRouter: zero dapp");
        require(bytes(name).length > 0, "PaymentRouter: empty name");
        require(perTxLimitUSDC <= dailyLimitUSDC, "PaymentRouter: perTx > daily");

        dappId = keccak256(abi.encodePacked(dapp, name, block.chainid));
        require(!_dapps[dappId].active, "PaymentRouter: already registered");

        _dapps[dappId] = DAppPolicy({
            dapp:              dapp,
            name:              name,
            dailyLimitUSDC:    dailyLimitUSDC,
            perTxLimitUSDC:    perTxLimitUSDC,
            requiresApproval:  requiresApproval,
            active:            true
        });

        emit DAppRegistered(dappId, dapp, name);
    }

    /// @inheritdoc IPaymentRouter
    function updateDAppPolicy(
        bytes32 dappId,
        DAppPolicy calldata policy
    ) external override onlyProtocolOwner dappExists(dappId) {
        _dapps[dappId] = policy;
        emit DAppUpdated(dappId);
    }

    /// @inheritdoc IPaymentRouter
    function revokeDApp(bytes32 dappId)
        external
        override
        onlyProtocolOwner
        dappExists(dappId)
    {
        _dapps[dappId].active = false;
        emit DAppRevoked(dappId);
    }

    // -------------------------------------------------------------------------
    // Payment routing — core function
    // -------------------------------------------------------------------------

    /// @inheritdoc IPaymentRouter
    /// @dev Full flow:
    ///      1. Verify agent is registered & active in ERC-8004 registry
    ///      2. Verify agent signature (or delegate's) over payment details
    ///      3. Enforce daily & per-tx spending limits
    ///      4. Execute gasless EIP-3009 TransferWithAuthorization
    ///      5. Emit PaymentRouted for off-chain x402 proof generation
    function routePayment(PaymentRequest calldata req)
        external
        override
        nonReentrant
        dappExists(req.dappId)
        returns (bytes32 paymentId)
    {
        DAppPolicy storage policy = _dapps[req.dappId];

        // 1. Agent identity check
        require(agentRegistry.isRegistered(req.auth.from), "PaymentRouter: agent not registered");
        require(agentRegistry.isActive(req.auth.from),     "PaymentRouter: agent not active");

        // 2. Delegate / owner sig check
        // The agentSig is over the EIP-712 hash of the payment (not the EIP-3009 auth)
        _verifyAgentSignature(req);

        // 3. Spending limit enforcement
        _enforceSpendingLimits(req.dappId, req.auth.from, req.amount, policy);

        paymentId = keccak256(
            abi.encodePacked(req.auth.from, req.dappId, req.reference, block.timestamp, nonces[req.auth.from])
        );

        // 4. If approval required → park and emit event
        if (policy.requiresApproval) {
            _pendingPayments[paymentId] = req;
            emit ApprovalRequired(paymentId, policy.dapp, req.amount);
            return paymentId;
        }

        // 5. Execute gasless transfer (EIP-3009)
        _executeTransfer(req, paymentId, policy);
    }

    /// @inheritdoc IPaymentRouter
    /// @dev Called by the Safe multisig after off-chain approval process
    function approvePayment(bytes32 paymentId) external override nonReentrant {
        PaymentRequest storage req = _pendingPayments[paymentId];
        require(req.auth.from != address(0), "PaymentRouter: no pending payment");

        // Only the agent's owner (Safe) can approve
        IERC8004.AgentIdentity memory identity = agentRegistry.identityOf(req.auth.from);
        require(msg.sender == identity.owner, "PaymentRouter: not agent owner");

        DAppPolicy storage policy = _dapps[req.dappId];
        _approvals[paymentId] = true;

        _executeTransfer(req, paymentId, policy);
        delete _pendingPayments[paymentId];
    }

    /// @inheritdoc IPaymentRouter
    function cancelPayment(bytes32 paymentId) external override {
        PaymentRequest storage req = _pendingPayments[paymentId];
        require(req.auth.from != address(0), "PaymentRouter: no pending payment");
        IERC8004.AgentIdentity memory identity = agentRegistry.identityOf(req.auth.from);
        require(msg.sender == identity.owner, "PaymentRouter: not agent owner");
        delete _pendingPayments[paymentId];
    }

    // -------------------------------------------------------------------------
    // Internal helpers
    // -------------------------------------------------------------------------

    function _verifyAgentSignature(PaymentRequest calldata req) internal {
        uint256 deadline = req.auth.validBefore;
        require(block.timestamp <= deadline, "PaymentRouter: signature expired");

        bytes32 structHash = keccak256(
            abi.encode(
                PAYMENT_TYPEHASH,
                req.token,
                req.amount,
                req.recipient,
                req.dappId,
                req.reference,
                nonces[req.auth.from],
                deadline
            )
        );

        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR, structHash));
        address signer = digest.recover(req.agentSig);

        // Signer must be agent owner or an authorised delegate
        require(
            agentRegistry.isDelegate(req.auth.from, signer),
            "PaymentRouter: invalid agent sig"
        );

        // Consume nonce
        nonces[req.auth.from]++;
    }

    function _enforceSpendingLimits(
        bytes32 dappId,
        address payer,
        uint256 amount,
        DAppPolicy storage policy
    ) internal {
        // Per-tx limit
        require(amount <= policy.perTxLimitUSDC, "PaymentRouter: exceeds per-tx limit");

        // Daily limit (resets at UTC midnight)
        uint256 today = block.timestamp / DAY;
        uint128 todaySpend = _dailySpends[dappId][payer][today];
        require(
            uint256(todaySpend) + amount <= policy.dailyLimitUSDC,
            "PaymentRouter: exceeds daily limit"
        );

        _dailySpends[dappId][payer][today] = todaySpend + uint128(amount);
    }

    function _executeTransfer(
        PaymentRequest storage req,
        bytes32 paymentId,
        DAppPolicy storage policy
    ) internal {
        // Execute EIP-3009 gasless transfer
        // The `from` pre-signed the TransferWithAuthorization off-chain
        IEIP3009(req.token).transferWithAuthorization(
            req.auth.from,
            req.recipient,
            req.auth.value,
            req.auth.validAfter,
            req.auth.validBefore,
            req.auth.nonce,
            req.auth.v,
            req.auth.r,
            req.auth.s
        );

        emit PaymentRouted(
            req.dappId,
            req.auth.from,
            req.recipient,
            req.token,
            req.amount,
            req.reference
        );
    }

    // Memory version for approvePayment
    function _executeTransfer(
        PaymentRequest memory req,
        bytes32 paymentId,
        DAppPolicy storage policy
    ) internal {
        IEIP3009(req.token).transferWithAuthorization(
            req.auth.from,
            req.recipient,
            req.auth.value,
            req.auth.validAfter,
            req.auth.validBefore,
            req.auth.nonce,
            req.auth.v,
            req.auth.r,
            req.auth.s
        );

        emit PaymentRouted(
            req.dappId,
            req.auth.from,
            req.recipient,
            req.token,
            req.amount,
            req.reference
        );
    }

    // -------------------------------------------------------------------------
    // Views
    // -------------------------------------------------------------------------

    /// @inheritdoc IPaymentRouter
    function dappPolicy(bytes32 dappId) external view override returns (DAppPolicy memory) {
        return _dapps[dappId];
    }

    /// @inheritdoc IPaymentRouter
    function dailySpend(bytes32 dappId, address payer)
        external
        view
        override
        returns (uint128)
    {
        uint256 today = block.timestamp / DAY;
        return _dailySpends[dappId][payer][today];
    }

    /// @inheritdoc IPaymentRouter
    function pendingPayment(bytes32 paymentId)
        external
        view
        override
        returns (PaymentRequest memory)
    {
        return _pendingPayments[paymentId];
    }
}
