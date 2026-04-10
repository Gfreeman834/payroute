// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IPaymentRouter — x402-compatible corporate payment routing interface
/// @notice Handles gasless EIP-3009 payments routed through corporate multi-sig
///         wallets to any dApp that implements the x402 HTTP payment standard.
interface IPaymentRouter {
    // -------------------------------------------------------------------------
    // Structs
    // -------------------------------------------------------------------------

    /// @notice EIP-3009 TransferWithAuthorization payload (gasless USDC/EURC)
    struct TransferAuth {
        address from;
        address to;
        uint256 value;
        uint256 validAfter;
        uint256 validBefore;
        bytes32 nonce;
        uint8   v;
        bytes32 r;
        bytes32 s;
    }

    /// @notice Spending policy attached to a dApp
    struct DAppPolicy {
        address dapp;                // dApp contract or payee address
        string  name;                // Human-readable name
        uint128 dailyLimitUSDC;      // Max daily spend in USDC (6 decimals)
        uint128 perTxLimitUSDC;      // Max per-transaction spend
        bool    requiresApproval;    // True → Safe multisig must approve
        bool    active;
    }

    /// @notice Route a payment from corporate vault to a dApp
    struct PaymentRequest {
        address          token;      // USDC, EURC, or any EIP-3009 token
        uint256          amount;     // Amount in token's decimals
        address          recipient;  // dApp / service payee
        bytes32          dappId;     // Registered dApp identifier
        bytes32          reference;  // Invoice / session reference
        TransferAuth     auth;       // Pre-signed EIP-3009 authorization
        bytes            agentSig;   // ERC-8004 agent's signature
    }

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event PaymentRouted(
        bytes32 indexed dappId,
        address indexed payer,
        address indexed recipient,
        address token,
        uint256 amount,
        bytes32 reference
    );
    event DAppRegistered(bytes32 indexed dappId, address dapp, string name);
    event DAppUpdated(bytes32 indexed dappId);
    event DAppRevoked(bytes32 indexed dappId);
    event PolicyViolation(bytes32 indexed dappId, address payer, string reason);
    event ApprovalRequired(bytes32 indexed paymentId, address dapp, uint256 amount);

    // -------------------------------------------------------------------------
    // dApp registry
    // -------------------------------------------------------------------------

    /// @notice Register a new dApp with spending policy
    function registerDApp(
        address dapp,
        string calldata name,
        uint128 dailyLimitUSDC,
        uint128 perTxLimitUSDC,
        bool requiresApproval
    ) external returns (bytes32 dappId);

    /// @notice Update an existing dApp policy
    function updateDAppPolicy(bytes32 dappId, DAppPolicy calldata policy) external;

    /// @notice Revoke a dApp registration
    function revokeDApp(bytes32 dappId) external;

    // -------------------------------------------------------------------------
    // Payment routing
    // -------------------------------------------------------------------------

    /// @notice Route a gasless EIP-3009 payment to a registered dApp
    /// @dev    Validates agent identity (ERC-8004), checks spending limits,
    ///         executes TransferWithAuthorization, emits audit event
    function routePayment(PaymentRequest calldata req) external returns (bytes32 paymentId);

    /// @notice Approve a pending payment (for dApps with requiresApproval = true)
    function approvePayment(bytes32 paymentId) external;

    /// @notice Cancel a pending payment
    function cancelPayment(bytes32 paymentId) external;

    // -------------------------------------------------------------------------
    // Views
    // -------------------------------------------------------------------------

    function dappPolicy(bytes32 dappId) external view returns (DAppPolicy memory);
    function dailySpend(bytes32 dappId, address payer) external view returns (uint128);
    function pendingPayment(bytes32 paymentId) external view returns (PaymentRequest memory);
}
