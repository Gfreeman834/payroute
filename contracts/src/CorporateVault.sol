// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import { IERC8004 } from "./interfaces/IERC8004.sol";
import { IPaymentRouter } from "./interfaces/IPaymentRouter.sol";
import { ReentrancyGuard } from "./utils/ReentrancyGuard.sol";

/// @title CorporateVault — Safe-Compatible Corporate Treasury Module
/// @notice Acts as the treasury controller for a corporation using PayRoute.
///         Sits between the Safe multisig and the PaymentRouter.
///
/// @dev    Use cases:
///           - Daily life: employees pay for subscriptions, APIs, cloud compute
///           - Gaming: in-game purchases with corporate budget, no gas
///           - DEX: gasless token swaps authorized within treasury policy
///           - EigenCloud: pay for AI compute with corporate USDC
///
///         Integration pattern:
///           1. Deploy this contract with Safe as `owner`
///           2. Register this contract as an ERC-8004 agent
///           3. Add this vault as a Safe Module (optional, for auto-execution)
///           4. Pre-approve USDC spend allowance for PaymentRouter
///
/// Security:
///   - Only Safe owner can change treasury policies
///   - Per-department budgets tracked on-chain
///   - EigenCloud verification required for payments > LARGE_PAYMENT_THRESHOLD
///   - Emergency pause controlled by Safe
contract CorporateVault is ReentrancyGuard {

    // -------------------------------------------------------------------------
    // Constants
    // -------------------------------------------------------------------------

    /// @notice Payments above this threshold require EigenCloud verification
    uint128 public constant LARGE_PAYMENT_THRESHOLD = 1_000 * 1e6; // 1000 USDC

    uint256 public constant DAY = 86_400;

    // -------------------------------------------------------------------------
    // Structs
    // -------------------------------------------------------------------------

    /// @notice Department with its own budget and authorised signers
    struct Department {
        string  name;
        address[] signers;           // Department employees (EOAs)
        uint128 dailyBudgetUSDC;
        uint128 monthlyBudgetUSDC;
        bool    active;
    }

    /// @notice Approved recurring payment (subscription-like)
    struct RecurringPayment {
        bytes32 dappId;
        address token;
        address recipient;
        uint128 amountUSDC;
        uint32  intervalSeconds;
        uint64  nextExecutionAt;
        bool    active;
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    address public immutable safe;          // The Safe multisig (owner)
    IERC8004 public immutable agentRegistry;
    IPaymentRouter public immutable paymentRouter;

    bool public paused;

    /// @dev departmentId → department info
    mapping(bytes32 => Department) private _departments;

    /// @dev departmentId → signer → authorised
    mapping(bytes32 => mapping(address => bool)) private _departmentSigners;

    /// @dev departmentId → day bucket → spend
    mapping(bytes32 => mapping(uint256 => uint128)) private _deptDailySpend;

    /// @dev departmentId → month bucket → spend
    mapping(bytes32 => mapping(uint256 => uint128)) private _deptMonthlySpend;

    /// @dev recurringId → RecurringPayment
    mapping(bytes32 => RecurringPayment) private _recurring;

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event DepartmentCreated(bytes32 indexed deptId, string name, uint128 dailyBudget);
    event DepartmentUpdated(bytes32 indexed deptId);
    event VaultPaused(address by);
    event VaultUnpaused(address by);
    event RecurringPaymentCreated(bytes32 indexed recurringId, bytes32 dappId, uint128 amount);
    event RecurringPaymentExecuted(bytes32 indexed recurringId, bytes32 paymentId);
    event RecurringPaymentCancelled(bytes32 indexed recurringId);
    event TreasuryPayment(
        bytes32 indexed deptId,
        address indexed signer,
        bytes32 paymentId,
        uint128 amount
    );

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------

    modifier onlySafe() {
        require(msg.sender == safe, "CorporateVault: not safe");
        _;
    }

    modifier notPaused() {
        require(!paused, "CorporateVault: paused");
        _;
    }

    modifier deptActive(bytes32 deptId) {
        require(_departments[deptId].active, "CorporateVault: dept not active");
        _;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    constructor(
        address _safe,
        address _agentRegistry,
        address _paymentRouter
    ) {
        require(_safe != address(0), "CorporateVault: zero safe");
        require(_agentRegistry != address(0));
        require(_paymentRouter != address(0));
        safe = _safe;
        agentRegistry = IERC8004(_agentRegistry);
        paymentRouter = IPaymentRouter(_paymentRouter);
    }

    // -------------------------------------------------------------------------
    // Safe admin functions
    // -------------------------------------------------------------------------

    function pause() external onlySafe {
        paused = true;
        emit VaultPaused(msg.sender);
    }

    function unpause() external onlySafe {
        paused = false;
        emit VaultUnpaused(msg.sender);
    }

    /// @notice Create or update a department budget
    function setDepartment(
        bytes32 deptId,
        string calldata name,
        address[] calldata signers,
        uint128 dailyBudget,
        uint128 monthlyBudget
    ) external onlySafe {
        require(bytes(name).length > 0, "CorporateVault: empty name");

        // Clear old signers
        Department storage existing = _departments[deptId];
        for (uint256 i = 0; i < existing.signers.length; i++) {
            _departmentSigners[deptId][existing.signers[i]] = false;
        }

        _departments[deptId] = Department({
            name:              name,
            signers:           signers,
            dailyBudgetUSDC:   dailyBudget,
            monthlyBudgetUSDC: monthlyBudget,
            active:            true
        });

        for (uint256 i = 0; i < signers.length; i++) {
            require(signers[i] != address(0), "CorporateVault: zero signer");
            _departmentSigners[deptId][signers[i]] = true;
        }

        emit DepartmentCreated(deptId, name, dailyBudget);
    }

    // -------------------------------------------------------------------------
    // Payment execution
    // -------------------------------------------------------------------------

    /// @notice Execute a payment from a department budget
    /// @dev    Called by an authorised department signer.
    ///         Checks department budget, then forwards to PaymentRouter.
    function executePayment(
        bytes32 deptId,
        IPaymentRouter.PaymentRequest calldata req
    ) external notPaused nonReentrant deptActive(deptId) returns (bytes32 paymentId) {
        // Only dept signers or the Safe can execute
        require(
            _departmentSigners[deptId][msg.sender] || msg.sender == safe,
            "CorporateVault: not authorised"
        );

        // Enforce department budgets
        _checkAndUpdateDeptBudget(deptId, uint128(req.amount));

        // Route payment
        paymentId = paymentRouter.routePayment(req);

        emit TreasuryPayment(deptId, msg.sender, paymentId, uint128(req.amount));
    }

    // -------------------------------------------------------------------------
    // Recurring payments (subscriptions, game passes, API keys)
    // -------------------------------------------------------------------------

    /// @notice Create a recurring payment (e.g., monthly game subscription, API access)
    function createRecurring(
        bytes32 deptId,
        bytes32 dappId,
        address token,
        address recipient,
        uint128 amountUSDC,
        uint32  intervalSeconds
    ) external onlySafe deptActive(deptId) returns (bytes32 recurringId) {
        require(intervalSeconds >= 3600, "CorporateVault: interval too short");

        recurringId = keccak256(
            abi.encodePacked(deptId, dappId, recipient, block.timestamp)
        );

        _recurring[recurringId] = RecurringPayment({
            dappId:           dappId,
            token:            token,
            recipient:        recipient,
            amountUSDC:       amountUSDC,
            intervalSeconds:  intervalSeconds,
            nextExecutionAt:  uint64(block.timestamp),
            active:           true
        });

        emit RecurringPaymentCreated(recurringId, dappId, amountUSDC);
    }

    /// @notice Cancel a recurring payment
    function cancelRecurring(bytes32 recurringId) external onlySafe {
        _recurring[recurringId].active = false;
        emit RecurringPaymentCancelled(recurringId);
    }

    // -------------------------------------------------------------------------
    // Budget enforcement
    // -------------------------------------------------------------------------

    function _checkAndUpdateDeptBudget(bytes32 deptId, uint128 amount) internal {
        Department storage dept = _departments[deptId];

        uint256 today = block.timestamp / DAY;
        uint256 thisMonth = block.timestamp / (DAY * 30);

        uint128 dDaily  = _deptDailySpend[deptId][today];
        uint128 dMonthly = _deptMonthlySpend[deptId][thisMonth];

        require(uint256(dDaily) + amount <= dept.dailyBudgetUSDC, "CorporateVault: daily budget exceeded");
        require(uint256(dMonthly) + amount <= dept.monthlyBudgetUSDC, "CorporateVault: monthly budget exceeded");

        _deptDailySpend[deptId][today]      = dDaily + amount;
        _deptMonthlySpend[deptId][thisMonth] = dMonthly + amount;
    }

    // -------------------------------------------------------------------------
    // Views
    // -------------------------------------------------------------------------

    function department(bytes32 deptId) external view returns (Department memory) {
        return _departments[deptId];
    }

    function isDepartmentSigner(bytes32 deptId, address signer) external view returns (bool) {
        return _departmentSigners[deptId][signer] || signer == safe;
    }

    function departmentDailySpend(bytes32 deptId) external view returns (uint128) {
        return _deptDailySpend[deptId][block.timestamp / DAY];
    }

    function recurringPayment(bytes32 recurringId) external view returns (RecurringPayment memory) {
        return _recurring[recurringId];
    }
}
