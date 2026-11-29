// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (c) 2025 Morpho Association
pragma solidity ^0.8.0;

import {Offer, Market, CollateralParams} from "../../interfaces/IAwakening.sol";

/// @dev keccak256("CollateralParams(address token,address oracle)").
bytes32 constant COLLATERAL_PARAMS_TYPEHASH = 0x0c4f2c279b10d8346c4943fffb51f100eab965e879d825d0f6ee977f53052237;
/// @dev keccak256(bytes.concat(MARKET_TYPE, COLLATERAL_PARAMS_TYPE)).
bytes32 constant MARKET_TYPEHASH = 0xd20ff88e618f8d7b28c077e547d16b643d52cecbf8c5377b6ed3efbb986b0dfc;
/// @dev keccak256(bytes.concat(OFFER_TYPE, COLLATERAL_PARAMS_TYPE, MARKET_TYPE)).
bytes32 constant OFFER_TYPEHASH = 0x8fbc4c46b9c3da06afdc1706954892f7b049318efbd0b7cac6da9cf1015cf84d;

library HashLib {
    error LeafIndexOutOfRange();
    error TreeTooHigh();

    /// @dev Returns the EIP-712 typehash of OfferTree(Offer[2]...[2] offerTree) with height levels.
    /// @dev Same as keccak256(bytes.concat("OfferTree(Offer[2]...[2] offerTree)", COLLATERAL_PARAMS_TYPE,
    /// MARKET_TYPE, OFFER_TYPE)).
    /// @dev Reverts if height is greater than 20.
    function offerTreeTypeHash(uint256 height) internal pure returns (bytes32) {
        if (height <= 10) {
            if (height == 0) return 0x1068581630ae17b8fd5f739868772d92f4f1fa9a9cfe4425fcf86facd33a66f5;
            if (height == 1) return 0x74988d3cfd349686eeaa9d290426326e8effdd3a9c506a283e6ceec068de71b9;
            if (height == 2) return 0x4a2e6e61768217a7f5eede6b05d4cfd8278ebda68fe876b8002ddee5badc9669;
            if (height == 3) return 0xac61ea05ef7dd6296e87b30ca694c3fa6e7fdcedf837de558dc3707b751bf1f8;
            if (height == 4) return 0xc212b823a0f49efd5923748992015c39f1c1746ece380ea1c7795bbe83d71620;
            if (height == 5) return 0x4b4b7474b997a7eb11fe1ab5bfc951972e7c4caa2d129a8ccdf11903947aacb6;
            if (height == 6) return 0xc6d0209fde5fd36c09582742587749bf87cb237a6bd979e5570ebc9e0cef1cdb;
            if (height == 7) return 0xe0e844d1d742f889108488439d36aedf51d2dd1d0a8df150ed3bd7f033f5e605;
            if (height == 8) return 0x77665ccbad80f4fb9f4893bab7c14b1f90ccf4ba616fa26e0264336497791194;
            if (height == 9) return 0x0ae8495327cbe52e50d776293a533f250da42d903bcd51a3fed5ed42e163a798;
            return 0x807f71b048d9ca4d36370c1771a42543b0b8b79b089adef4c55f1d5b34a6c9a0;
        } else {
            if (height == 11) return 0xc31141b0cf49be33e26e07e1be5c7828ec4dc00ceed93dc4fd7f5dfefcc6041e;
            if (height == 12) return 0x79ab21ba27d3cf7e1ee0118ea57e386386acf1e9e2eee9c89dc82ce82f9afda2;
            if (height == 13) return 0xfe089a831667d67c6bf0ab3f1994eceebb2e57aaba16e68ac0d9d5fcb078e9c6;
            if (height == 14) return 0x3edc202e1d8a5dde598aa7ebfdbbfcf20b77d9eb1d573620e1af9a33ec30f25a;
            if (height == 15) return 0x16ff400b58bf612b2e23bb03746a0bfebd4c61e5fdecba1f5357c7f749f070cb;
            if (height == 16) return 0xa41118dbadfd33928cf9387419d65d86d047452f7223a6bd2a2e114adae650ef;
            if (height == 17) return 0xdbbb06ff45e09fa75ec3d1eeb3d37a170883a3fcaa348f4859f7bcafb74b563f;
            if (height == 18) return 0x914efe0ed832239cfe5cf43e7f07d00eea1e8c96c59df62b6a50d9a0adeb02eb;
            if (height == 19) return 0xb84c4cb4d331d20cf6ba42ed14e923c4fe6b013eddd534d2763e610cc17ca8ed;
            if (height == 20) return 0x5bf4ae1bd21a66eb26ead10157ee7e3eeac08a41f69c29c06a18799a25279460;
            revert TreeTooHigh();
        }
    }

    /// @dev Verifies a Merkle proof using the leaf index to determine the left/right position of each sibling.
    /// @dev Works for offer-tree heights up to 256, the bit-width of leafIndex.
    function isLeaf(bytes32 root, bytes32 leafHash, uint256 leafIndex, bytes32[] memory proof)
        internal
        pure
        returns (bool)
    {
        require(leafIndex >> proof.length == 0, LeafIndexOutOfRange());
        bytes32 currentHash = leafHash;
        for (uint256 i = 0; i < proof.length; i++) {
            currentHash = (leafIndex >> i) & 1 == 0 ? hashNode(currentHash, proof[i]) : hashNode(proof[i], currentHash);
        }
        return currentHash == root;
    }

    /// @dev Returns the keccak256 hash of the concatenation of left and right.
    function hashNode(bytes32 left, bytes32 right) internal pure returns (bytes32 value) {
        assembly ("memory-safe") {
            mstore(0x00, left)
            mstore(0x20, right)
            value := keccak256(0x00, 0x40)
        }
    }

    /// @dev Computes the EIP-712 hash struct of a CollateralParams.
    function hashCollateralParams(CollateralParams memory collateralParams) internal pure returns (bytes32) {
        return keccak256(abi.encode(COLLATERAL_PARAMS_TYPEHASH, collateralParams.token, collateralParams.oracle));
    }

    /// @dev Computes the EIP-712 hash struct of a Market.
    function hashMarket(Market memory market) internal pure returns (bytes32) {
        bytes32[] memory collateralParamsHashes = new bytes32[](market.collateralParams.length);
        for (uint256 i = 0; i < market.collateralParams.length; i++) {
            collateralParamsHashes[i] = hashCollateralParams(market.collateralParams[i]);
        }

        bytes32 collateralParamsHash;
        // same as keccak256(abi.encodePacked(collateralParamsHashes));
        assembly ("memory-safe") {
            collateralParamsHash := keccak256(
                add(collateralParamsHashes, 0x20),
                mul(mload(collateralParamsHashes), 0x20)
            )
        }

        return keccak256(
            abi.encode(
                MARKET_TYPEHASH,
                market.loanToken,
                collateralParamsHash,
                market.maturity,
                market.maxStrike,
                market.penaltyPct,
                market.enterGate
            )
        );
    }

    /// @dev Computes the EIP-712 hash struct of an Offer.
    function hashOffer(Offer memory offer) internal pure returns (bytes32) {
        return keccak256(
            abi.encode(
                OFFER_TYPEHASH,
                hashMarket(offer.market),
                offer.buy,
                offer.maker,
                offer.start,
                offer.expiry,
                offer.tick,
                offer.group,
                offer.callback,
                keccak256(offer.callbackData),
                offer.receiverIfMakerIsSeller,
                offer.ratifier,
                offer.reduceOnly,
                offer.maxUnits,
                offer.maxAssets,
                offer.maxCollateral
            )
        );
    }
}
