// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "forge-std/Script.sol";
import { CorporateAgent } from "../src/CorporateAgent.sol";
import { PaymentRouter }  from "../src/PaymentRouter.sol";
import { CorporateVault } from "../src/CorporateVault.sol";

/// @title Deploy — PayRoute full stack deployment
/// @dev  Usage:
///
///   # Sepolia testnet:
///   forge script contracts/script/Deploy.s.sol \
///     --rpc-url $RPC_SEPOLIA --broadcast --verify -vvvv
///
///   # Base mainnet:
///   forge script contracts/script/Deploy.s.sol \
///     --rpc-url $RPC_BASE --broadcast --verify -vvvv
///
///   Environment variables required:
///     PRIVATE_KEY       — deployer private key
///     PROTOCOL_OWNER    — protocol admin address
///     SAFE_ADDRESS      — corporate Safe multisig address
///     EIGENCLOUD_OPR    — EigenCloud operator address for verifier
///     USDC_ADDRESS      — USDC contract on the target chain
contract Deploy is Script {

    // Known USDC addresses per chain
    mapping(uint256 => address) usdcByChain;

    function setUp() public {
        usdcByChain[1]        = 0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48; // Ethereum
        usdcByChain[8453]     = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913; // Base
        usdcByChain[42161]    = 0xaf88d065e77c8cC2239327C5EDb3A432268e5831; // Arbitrum
        usdcByChain[11155111] = 0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238; // Sepolia USDC
        usdcByChain[84532]    = 0x036CbD53842c5426634e7929541eC2318f3dCF7e; // Base Sepolia USDC
    }

    function run() external {
        uint256 deployerKey   = vm.envUint("PRIVATE_KEY");
        address protocolOwner = vm.envOr("PROTOCOL_OWNER", vm.addr(deployerKey));
        address safe          = vm.envOr("SAFE_ADDRESS",   vm.addr(deployerKey));
        address eigenOpr      = vm.envOr("EIGENCLOUD_OPR", vm.addr(deployerKey));
        address usdc          = usdcByChain[block.chainid];

        console.log("=== PayRoute Deployment ===");
        console.log("Chain ID:      ", block.chainid);
        console.log("Deployer:      ", vm.addr(deployerKey));
        console.log("ProtocolOwner: ", protocolOwner);
        console.log("Safe:          ", safe);
        console.log("USDC:          ", usdc);

        vm.startBroadcast(deployerKey);

        // 1. Deploy CorporateAgent registry
        CorporateAgent agentRegistry = new CorporateAgent(protocolOwner);
        console.log("CorporateAgent:", address(agentRegistry));

        // 2. Register EigenCloud verifier
        agentRegistry.addVerifier(eigenOpr);
        console.log("EigenCloud verifier added:", eigenOpr);

        // 3. Deploy PaymentRouter
        PaymentRouter router = new PaymentRouter(
            protocolOwner,
            address(agentRegistry),
            _chainName()
        );
        console.log("PaymentRouter: ", address(router));

        // 4. Deploy CorporateVault (with Safe as owner)
        CorporateVault vault = new CorporateVault(
            safe,
            address(agentRegistry),
            address(router)
        );
        console.log("CorporateVault:", address(vault));

        // 5. Register example dApps
        bytes32 gameId = router.registerDApp(
            makeAddr("GameDApp"),
            "Web3 Game",
            1_000 * 1e6,   // $1,000 daily
            100  * 1e6,    // $100 per tx
            false
        );
        console.log("GameDApp registered:", vm.toString(gameId));

        bytes32 dexId = router.registerDApp(
            makeAddr("DEX"),
            "EigenDEX",
            50_000 * 1e6,  // $50,000 daily
            5_000  * 1e6,  // $5,000 per tx
            true           // large swaps require Safe approval
        );
        console.log("DEX registered:", vm.toString(dexId));

        bytes32 eigenCloudId = router.registerDApp(
            makeAddr("EigenCloud"),
            "EigenCloud Compute",
            10_000 * 1e6,
            1_000  * 1e6,
            false
        );
        console.log("EigenCloud dApp registered:", vm.toString(eigenCloudId));

        vm.stopBroadcast();

        // Write deployment addresses to JSON
        string memory json = string(abi.encodePacked(
            '{"chainId":', vm.toString(block.chainid),
            ',"agentRegistry":"', vm.toString(address(agentRegistry)),
            '","paymentRouter":"', vm.toString(address(router)),
            '","corporateVault":"', vm.toString(address(vault)),
            '","gameId":"', vm.toString(gameId),
            '","dexId":"', vm.toString(dexId),
            '","eigenCloudId":"', vm.toString(eigenCloudId),
            '"}'
        ));

        vm.writeFile(
            string(abi.encodePacked("./deployments/", vm.toString(block.chainid), ".json")),
            json
        );

        console.log("=== Deployment complete ===");
    }

    function _chainName() internal view returns (string memory) {
        if (block.chainid == 1)        return "mainnet";
        if (block.chainid == 8453)     return "base";
        if (block.chainid == 42161)    return "arbitrum";
        if (block.chainid == 11155111) return "sepolia";
        if (block.chainid == 84532)    return "base-sepolia";
        return "unknown";
    }

}
