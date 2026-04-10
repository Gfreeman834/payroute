// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IERC8004 — Trustless Agents Standard Interface
/// @notice ERC-8004 defines on-chain identity, reputation, and task validation
///         for autonomous AI/corporate agents. Enables trustless agent-to-agent
///         and agent-to-dApp interactions.
/// @dev https://eips.ethereum.org/EIPS/eip-8004
interface IERC8004 {
    // -------------------------------------------------------------------------
    // Structs
    // -------------------------------------------------------------------------

    /// @notice Agent identity record
    struct AgentIdentity {
        address owner;          // Controlling EOA or Safe multisig
        string  metadataURI;    // IPFS URI: name, description, capabilities
        uint64  registeredAt;   // Block timestamp of registration
        uint64  updatedAt;      // Last update timestamp
        bool    active;         // Whether agent is currently active
        AgentType agentType;    // Corporate, AI, or Hybrid
    }

    /// @notice Reputation snapshot
    struct ReputationRecord {
        uint64  totalPayments;       // Total x402 payments made
        uint128 totalVolumeUSDC;     // Cumulative USDC paid (6 decimals)
        uint64  successfulTasks;     // EigenCloud-verified completions
        uint64  failedTasks;         // Failed / disputed tasks
        uint32  score;               // 0–10000 basis points
        uint64  lastUpdated;
    }

    /// @notice Signed task result for on-chain validation
    struct TaskResult {
        bytes32 taskId;
        address agent;
        bytes32 outputHash;    // keccak256 of the output
        address verifier;      // EigenCloud operator address
        bytes   verifierSig;   // EigenCloud operator signature over (taskId, outputHash)
        uint64  completedAt;
    }

    // -------------------------------------------------------------------------
    // Enums
    // -------------------------------------------------------------------------

    enum AgentType { Corporate, AI, Hybrid }

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event AgentRegistered(address indexed agent, address indexed owner, AgentType agentType);
    event AgentUpdated(address indexed agent, string metadataURI);
    event AgentDeactivated(address indexed agent);
    event ReputationUpdated(address indexed agent, uint32 newScore);
    event TaskRecorded(bytes32 indexed taskId, address indexed agent, bool success);
    event DelegateAdded(address indexed agent, address indexed delegate);
    event DelegateRemoved(address indexed agent, address indexed delegate);

    // -------------------------------------------------------------------------
    // Core registration
    // -------------------------------------------------------------------------

    /// @notice Register a new agent identity
    /// @param metadataURI IPFS URI containing agent metadata JSON
    /// @param agentType   Corporate (multisig-controlled), AI, or Hybrid
    function registerAgent(string calldata metadataURI, AgentType agentType) external;

    /// @notice Update agent metadata
    function updateAgent(address agent, string calldata metadataURI) external;

    /// @notice Deactivate an agent (owner only)
    function deactivateAgent(address agent) external;

    // -------------------------------------------------------------------------
    // Delegation (for multi-sig corporate wallets)
    // -------------------------------------------------------------------------

    /// @notice Authorize a delegate signer (e.g., employee EOA)
    function addDelegate(address agent, address delegate) external;

    /// @notice Revoke a delegate
    function removeDelegate(address agent, address delegate) external;

    /// @notice Check if address is a valid delegate for agent
    function isDelegate(address agent, address delegate) external view returns (bool);

    // -------------------------------------------------------------------------
    // Reputation
    // -------------------------------------------------------------------------

    /// @notice Record a task result with EigenCloud verifier signature
    function recordTaskResult(TaskResult calldata result) external;

    /// @notice Get current reputation score (0–10000)
    function reputationOf(address agent) external view returns (uint32);

    /// @notice Full reputation record
    function reputationRecord(address agent) external view returns (ReputationRecord memory);

    // -------------------------------------------------------------------------
    // Queries
    // -------------------------------------------------------------------------

    function identityOf(address agent) external view returns (AgentIdentity memory);
    function isRegistered(address agent) external view returns (bool);
    function isActive(address agent) external view returns (bool);
}
