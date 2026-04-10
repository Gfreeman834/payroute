// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "forge-std/Test.sol";
import { PaymentRouter } from "../src/PaymentRouter.sol";
import { CorporateAgent } from "../src/CorporateAgent.sol";
import { IPaymentRouter } from "../src/interfaces/IPaymentRouter.sol";
import { IERC8004 } from "../src/interfaces/IERC8004.sol";

/// @dev Minimal mock EIP-3009 token (USDC-like)
contract MockUSDC {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(bytes32 => bool)) public authorizationState;

    event Transfer(address indexed from, address indexed to, uint256 value);

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function transferWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8, bytes32, bytes32  // sig fields — not validated in mock
    ) external {
        require(block.timestamp > validAfter,  "USDC: not yet valid");
        require(block.timestamp < validBefore, "USDC: expired");
        require(!authorizationState[from][nonce], "USDC: nonce used");
        require(balanceOf[from] >= value, "USDC: insufficient balance");
        authorizationState[from][nonce] = true;
        balanceOf[from] -= value;
        balanceOf[to]   += value;
        emit Transfer(from, to, value);
    }
}

contract PaymentRouterTest is Test {
    PaymentRouter   public router;
    CorporateAgent  public agentReg;
    MockUSDC        public usdc;

    address public protocolOwner = makeAddr("protocolOwner");
    address public dapp          = makeAddr("gameDApp");
    address public recipient     = makeAddr("dappRecipient");

    uint256 private safeKey      = 0x5AFE;
    address public  safe;          // Safe multisig (corporate agent)

    uint256 private employeeKey  = 0xE5;
    address public  employee;

    bytes32 public  dappId;

    function setUp() public {
        safe     = vm.addr(safeKey);
        employee = vm.addr(employeeKey);

        // Deploy contracts
        agentReg = new CorporateAgent(protocolOwner);
        router   = new PaymentRouter(protocolOwner, address(agentReg), "test");
        usdc     = new MockUSDC();

        // Fund corporate wallet
        usdc.mint(safe, 100_000 * 1e6); // 100,000 USDC

        // Register corporate agent
        vm.prank(safe);
        agentReg.registerAgent("ipfs://corp", IERC8004.AgentType.Corporate);

        // Add employee as delegate
        vm.prank(safe);
        agentReg.addDelegate(safe, employee);

        // Register dApp with 10,000 USDC daily limit, 500 USDC per-tx
        vm.prank(protocolOwner);
        dappId = router.registerDApp(
            dapp,
            "Awesome Game",
            10_000 * 1e6,   // daily limit
            500 * 1e6,       // per-tx limit
            false            // no approval needed
        );
    }

    // -------------------------------------------------------------------------
    // dApp registration
    // -------------------------------------------------------------------------

    function test_RegisterDApp() public view {
        IPaymentRouter.DAppPolicy memory policy = router.dappPolicy(dappId);
        assertEq(policy.dapp, dapp);
        assertEq(policy.name, "Awesome Game");
        assertEq(policy.dailyLimitUSDC, 10_000 * 1e6);
        assertTrue(policy.active);
    }

    function test_Revert_RegisterDApp_NotOwner() public {
        vm.prank(makeAddr("stranger"));
        vm.expectRevert("PaymentRouter: not owner");
        router.registerDApp(dapp, "Bad", 100e6, 10e6, false);
    }

    function test_RevokeDApp() public {
        vm.prank(protocolOwner);
        router.revokeDApp(dappId);
        assertFalse(router.dappPolicy(dappId).active);
    }

    // -------------------------------------------------------------------------
    // Payment routing
    // -------------------------------------------------------------------------

    function test_RoutePayment_Success() public {
        uint256 amount     = 50 * 1e6; // 50 USDC
        bytes32 nonce      = keccak256("nonce-1");
        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 3600;

        IPaymentRouter.PaymentRequest memory req = _buildPaymentRequest(
            amount, nonce, validAfter, validBefore
        );

        uint256 beforeBal = usdc.balanceOf(recipient);

        vm.prank(employee);
        bytes32 paymentId = router.routePayment(req);

        assertNotEq(paymentId, bytes32(0));
        assertEq(usdc.balanceOf(recipient), beforeBal + amount);
    }

    function test_RoutePayment_EmitsEvent() public {
        uint256 amount = 100 * 1e6;
        bytes32 ref    = keccak256("invoice-001");
        bytes32 nonce  = keccak256("nonce-2");

        IPaymentRouter.PaymentRequest memory req = _buildPaymentRequest(
            amount, nonce, block.timestamp - 1, block.timestamp + 3600
        );
        req.reference = ref;

        vm.expectEmit(true, true, true, false);
        emit IPaymentRouter.PaymentRouted(dappId, safe, recipient, address(usdc), amount, ref);

        vm.prank(employee);
        router.routePayment(req);
    }

    function test_DailySpendAccumulates() public {
        // Make 3 payments of 200 USDC each
        for (uint256 i = 0; i < 3; i++) {
            IPaymentRouter.PaymentRequest memory req = _buildPaymentRequest(
                200 * 1e6,
                keccak256(abi.encodePacked("nonce", i)),
                block.timestamp - 1,
                block.timestamp + 3600
            );
            vm.prank(employee);
            router.routePayment(req);
        }

        assertEq(router.dailySpend(dappId, safe), 600 * 1e6);
    }

    function test_Revert_ExceedsPerTxLimit() public {
        IPaymentRouter.PaymentRequest memory req = _buildPaymentRequest(
            600 * 1e6, // 600 > 500 limit
            keccak256("n1"),
            block.timestamp - 1,
            block.timestamp + 3600
        );

        vm.prank(employee);
        vm.expectRevert("PaymentRouter: exceeds per-tx limit");
        router.routePayment(req);
    }

    function test_Revert_ExceedsDailyLimit() public {
        // Exhaust daily limit: 20 × 500 USDC = 10,000 USDC
        for (uint256 i = 0; i < 20; i++) {
            IPaymentRouter.PaymentRequest memory req = _buildPaymentRequest(
                500 * 1e6,
                keccak256(abi.encodePacked("daily-nonce", i)),
                block.timestamp - 1,
                block.timestamp + 3600
            );
            vm.prank(employee);
            router.routePayment(req);
        }

        // 21st payment should fail
        IPaymentRouter.PaymentRequest memory overflow = _buildPaymentRequest(
            100 * 1e6,
            keccak256("overflow-nonce"),
            block.timestamp - 1,
            block.timestamp + 3600
        );
        vm.prank(employee);
        vm.expectRevert("PaymentRouter: exceeds daily limit");
        router.routePayment(overflow);
    }

    function test_Revert_UnregisteredAgent() public {
        address rogue = makeAddr("rogue");
        IPaymentRouter.TransferAuth memory auth = IPaymentRouter.TransferAuth({
            from: rogue, to: recipient, value: 10 * 1e6,
            validAfter: block.timestamp - 1, validBefore: block.timestamp + 3600,
            nonce: keccak256("r"), v: 0, r: bytes32(0), s: bytes32(0)
        });
        IPaymentRouter.PaymentRequest memory req = IPaymentRouter.PaymentRequest({
            token: address(usdc), amount: 10 * 1e6, recipient: recipient,
            dappId: dappId, reference: bytes32(0), auth: auth, agentSig: new bytes(65)
        });

        vm.prank(rogue);
        vm.expectRevert("PaymentRouter: agent not registered");
        router.routePayment(req);
    }

    function test_Revert_ExpiredSignature() public {
        IPaymentRouter.PaymentRequest memory req = _buildPaymentRequest(
            10 * 1e6,
            keccak256("expired"),
            block.timestamp - 7200,
            block.timestamp - 3600  // expired 1 hour ago
        );

        vm.prank(employee);
        vm.expectRevert("PaymentRouter: signature expired");
        router.routePayment(req);
    }

    // -------------------------------------------------------------------------
    // Approval-gated payments
    // -------------------------------------------------------------------------

    function test_ApprovalGatedPayment() public {
        // Register a dApp that requires Safe approval
        vm.prank(protocolOwner);
        bytes32 gatedDappId = router.registerDApp(
            makeAddr("gatedDApp"),
            "Enterprise SaaS",
            100_000 * 1e6,
            50_000 * 1e6,
            true  // requires approval
        );

        IPaymentRouter.PaymentRequest memory req = _buildPaymentRequestForDApp(
            gatedDappId,
            makeAddr("gatedDApp"),
            10_000 * 1e6,
            keccak256("gated-nonce"),
            block.timestamp - 1,
            block.timestamp + 3600
        );

        vm.expectEmit(false, true, false, false);
        emit IPaymentRouter.ApprovalRequired(bytes32(0), makeAddr("gatedDApp"), 10_000 * 1e6);

        vm.prank(employee);
        bytes32 paymentId = router.routePayment(req);

        // Payment is pending, not yet executed
        assertNotEq(paymentId, bytes32(0));

        // Safe approves
        vm.prank(safe);
        router.approvePayment(paymentId);
    }

    // -------------------------------------------------------------------------
    // Fuzz
    // -------------------------------------------------------------------------

    function testFuzz_RoutePayment_Amount(uint128 amount) public {
        vm.assume(amount > 0 && amount <= 500 * 1e6);

        IPaymentRouter.PaymentRequest memory req = _buildPaymentRequest(
            amount,
            keccak256(abi.encodePacked("fuzz", amount)),
            block.timestamp - 1,
            block.timestamp + 3600
        );

        vm.prank(employee);
        router.routePayment(req);

        assertEq(usdc.balanceOf(recipient), amount);
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    function _buildPaymentRequest(
        uint256 amount,
        bytes32 nonce,
        uint256 validAfter,
        uint256 validBefore
    ) internal view returns (IPaymentRouter.PaymentRequest memory req) {
        return _buildPaymentRequestForDApp(dappId, recipient, amount, nonce, validAfter, validBefore);
    }

    function _buildPaymentRequestForDApp(
        bytes32 _dappId,
        address _recipient,
        uint256 amount,
        bytes32 nonce,
        uint256 validAfter,
        uint256 validBefore
    ) internal view returns (IPaymentRouter.PaymentRequest memory req) {
        IPaymentRouter.TransferAuth memory auth = IPaymentRouter.TransferAuth({
            from:        safe,
            to:          _recipient,
            value:       amount,
            validAfter:  validAfter,
            validBefore: validBefore,
            nonce:       nonce,
            v: 0, r: bytes32(0), s: bytes32(0)  // mock USDC doesn't verify sig
        });

        // Build EIP-712 agent signature (employee signs)
        uint256 currentNonce = router.nonces(safe);
        bytes32 structHash = keccak256(
            abi.encode(
                router.PAYMENT_TYPEHASH(),
                address(usdc),
                amount,
                _recipient,
                _dappId,
                bytes32(0),
                currentNonce,
                validBefore
            )
        );
        bytes32 digest = keccak256(
            abi.encodePacked("\x19\x01", router.DOMAIN_SEPARATOR(), structHash)
        );
        (uint8 v2, bytes32 r2, bytes32 s2) = vm.sign(employeeKey, digest);

        req = IPaymentRouter.PaymentRequest({
            token:     address(usdc),
            amount:    amount,
            recipient: _recipient,
            dappId:    _dappId,
            reference: bytes32(0),
            auth:      auth,
            agentSig:  abi.encodePacked(r2, s2, v2)
        });
    }
}
