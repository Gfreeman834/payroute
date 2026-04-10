// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "forge-std/Test.sol";
import { CorporateAgent } from "../src/CorporateAgent.sol";
import { IERC8004 } from "../src/interfaces/IERC8004.sol";

contract CorporateAgentTest is Test {
    CorporateAgent public registry;

    address public owner    = makeAddr("owner");
    address public safe     = makeAddr("safe");
    address public employee = makeAddr("employee");
    address public verifier = makeAddr("eigenCloudVerifier");
    address public stranger = makeAddr("stranger");

    uint256 private verifierKey;
    address private verifierAddr;

    function setUp() public {
        registry = new CorporateAgent(owner);

        // Register a trusted EigenCloud verifier
        vm.prank(owner);
        registry.addVerifier(verifier);

        // Give verifier a known private key for sig tests
        verifierKey = 0xB0B;
        verifierAddr = vm.addr(verifierKey);

        // Re-add with known address
        vm.prank(owner);
        registry.addVerifier(verifierAddr);
    }

    // -------------------------------------------------------------------------
    // Registration
    // -------------------------------------------------------------------------

    function test_RegisterAgent_Corporate() public {
        vm.prank(safe);
        registry.registerAgent("ipfs://Qm.../metadata.json", IERC8004.AgentType.Corporate);

        assertTrue(registry.isRegistered(safe));
        assertTrue(registry.isActive(safe));

        IERC8004.AgentIdentity memory id = registry.identityOf(safe);
        assertEq(id.owner, safe);
        assertEq(uint8(id.agentType), uint8(IERC8004.AgentType.Corporate));
        assertEq(id.metadataURI, "ipfs://Qm.../metadata.json");
    }

    function test_RegisterAgent_EmitsEvent() public {
        vm.expectEmit(true, true, false, true);
        emit IERC8004.AgentRegistered(safe, safe, IERC8004.AgentType.Corporate);
        vm.prank(safe);
        registry.registerAgent("ipfs://test", IERC8004.AgentType.Corporate);
    }

    function test_Revert_RegisterTwice() public {
        vm.startPrank(safe);
        registry.registerAgent("ipfs://v1", IERC8004.AgentType.Corporate);
        vm.expectRevert("CorporateAgent: already registered");
        registry.registerAgent("ipfs://v2", IERC8004.AgentType.Corporate);
        vm.stopPrank();
    }

    function test_Revert_RegisterEmptyURI() public {
        vm.prank(safe);
        vm.expectRevert("CorporateAgent: empty URI");
        registry.registerAgent("", IERC8004.AgentType.Corporate);
    }

    function test_InitialReputationScore() public {
        vm.prank(safe);
        registry.registerAgent("ipfs://test", IERC8004.AgentType.Corporate);
        assertEq(registry.reputationOf(safe), 5000); // neutral starting score
    }

    // -------------------------------------------------------------------------
    // Delegation
    // -------------------------------------------------------------------------

    function test_AddDelegate() public {
        _registerSafe();
        vm.prank(safe);
        registry.addDelegate(safe, employee);
        assertTrue(registry.isDelegate(safe, employee));
    }

    function test_OwnerIsAlwaysDelegate() public {
        _registerSafe();
        // Owner (safe) itself should be a valid delegate
        assertTrue(registry.isDelegate(safe, safe));
    }

    function test_RemoveDelegate() public {
        _registerSafe();
        vm.startPrank(safe);
        registry.addDelegate(safe, employee);
        registry.removeDelegate(safe, employee);
        vm.stopPrank();
        assertFalse(registry.isDelegate(safe, employee));
    }

    function test_Revert_AddDelegate_NotOwner() public {
        _registerSafe();
        vm.prank(stranger);
        vm.expectRevert("CorporateAgent: not agent owner");
        registry.addDelegate(safe, employee);
    }

    function test_Revert_DuplicateDelegate() public {
        _registerSafe();
        vm.startPrank(safe);
        registry.addDelegate(safe, employee);
        vm.expectRevert("CorporateAgent: already delegate");
        registry.addDelegate(safe, employee);
        vm.stopPrank();
    }

    // -------------------------------------------------------------------------
    // Deactivation
    // -------------------------------------------------------------------------

    function test_DeactivateAgent() public {
        _registerSafe();
        vm.prank(safe);
        registry.deactivateAgent(safe);
        assertFalse(registry.isActive(safe));
        assertTrue(registry.isRegistered(safe)); // still registered, just inactive
    }

    function test_Revert_DeactivateNotOwner() public {
        _registerSafe();
        vm.prank(stranger);
        vm.expectRevert("CorporateAgent: not agent owner");
        registry.deactivateAgent(safe);
    }

    // -------------------------------------------------------------------------
    // Task recording & reputation
    // -------------------------------------------------------------------------

    function test_RecordSuccessfulTask() public {
        _registerSafe();

        bytes32 taskId     = keccak256("task-1");
        bytes32 outputHash = keccak256("result-1");
        uint64 ts          = uint64(block.timestamp);

        bytes32 digest = keccak256(
            abi.encode(taskId, safe, outputHash, verifierAddr, ts)
        );
        bytes32 ethDigest = keccak256(
            abi.encodePacked("\x19Ethereum Signed Message:\n32", digest)
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(verifierKey, ethDigest);
        bytes memory sig = abi.encodePacked(r, s, v);

        IERC8004.TaskResult memory result = IERC8004.TaskResult({
            taskId:      taskId,
            agent:       safe,
            outputHash:  outputHash,
            verifier:    verifierAddr,
            verifierSig: sig,
            completedAt: ts
        });

        registry.recordTaskResult(result);

        IERC8004.ReputationRecord memory rep = registry.reputationRecord(safe);
        assertEq(rep.successfulTasks, 1);
        assertEq(rep.failedTasks, 0);
        assertEq(rep.score, 10_000); // 1/1 = 100%
    }

    function test_Revert_ReplayTask() public {
        _registerSafe();

        bytes32 taskId     = keccak256("task-1");
        bytes32 outputHash = keccak256("result-1");
        uint64 ts          = uint64(block.timestamp);

        bytes32 digest    = keccak256(abi.encode(taskId, safe, outputHash, verifierAddr, ts));
        bytes32 ethDigest = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", digest));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(verifierKey, ethDigest);

        IERC8004.TaskResult memory result = IERC8004.TaskResult({
            taskId: taskId, agent: safe, outputHash: outputHash,
            verifier: verifierAddr, verifierSig: abi.encodePacked(r, s, v), completedAt: ts
        });

        registry.recordTaskResult(result);

        vm.expectRevert("CorporateAgent: task already recorded");
        registry.recordTaskResult(result);
    }

    function test_Revert_UntrustedVerifier() public {
        _registerSafe();

        bytes32 taskId = keccak256("task-x");
        IERC8004.TaskResult memory result = IERC8004.TaskResult({
            taskId: taskId, agent: safe, outputHash: keccak256("x"),
            verifier: stranger,  // not in eigenCloudVerifiers
            verifierSig: new bytes(65),
            completedAt: uint64(block.timestamp)
        });

        vm.expectRevert("CorporateAgent: untrusted verifier");
        registry.recordTaskResult(result);
    }

    // -------------------------------------------------------------------------
    // EigenCloud verifier management
    // -------------------------------------------------------------------------

    function test_AddAndRemoveVerifier() public {
        address newVerifier = makeAddr("newVerifier");
        vm.prank(owner);
        registry.addVerifier(newVerifier);
        assertTrue(registry.eigenCloudVerifiers(newVerifier));

        vm.prank(owner);
        registry.removeVerifier(newVerifier);
        assertFalse(registry.eigenCloudVerifiers(newVerifier));
    }

    function test_Revert_AddVerifier_NotOwner() public {
        vm.prank(stranger);
        vm.expectRevert("CorporateAgent: not owner");
        registry.addVerifier(makeAddr("x"));
    }

    // -------------------------------------------------------------------------
    // Fuzz tests
    // -------------------------------------------------------------------------

    function testFuzz_RegisterAgent(string calldata uri) public {
        vm.assume(bytes(uri).length > 0 && bytes(uri).length < 512);
        vm.prank(safe);
        registry.registerAgent(uri, IERC8004.AgentType.Corporate);
        assertEq(registry.identityOf(safe).metadataURI, uri);
    }

    function testFuzz_AddMultipleDelegates(address[] calldata delegates) public {
        vm.assume(delegates.length <= 10);
        _registerSafe();
        for (uint256 i = 0; i < delegates.length; i++) {
            vm.assume(delegates[i] != address(0));
            vm.assume(!registry.isDelegate(safe, delegates[i]));
            vm.prank(safe);
            registry.addDelegate(safe, delegates[i]);
            assertTrue(registry.isDelegate(safe, delegates[i]));
        }
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    function _registerSafe() internal {
        vm.prank(safe);
        registry.registerAgent("ipfs://corp-meta", IERC8004.AgentType.Corporate);
    }
}
