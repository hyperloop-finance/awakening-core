package xyz.hyperloop.awakening.chain;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class OfferCodecTest {
    static ObjectNode vector() throws Exception {
        return (ObjectNode)new ObjectMapper().readTree("""
          {"market":{"loanToken":"0x0000000000000000000000000000000000000011","collateralParams":[{"token":"0x0000000000000000000000000000000000000022","oracle":"0x0000000000000000000000000000000000000033"}],"maturity":"1793534400","maxStrike":"400000000000000000000000000000000000000","penaltyPct":"50000000000000000","enterGate":"0x0000000000000000000000000000000000000000"},"buy":true,"maker":"0x0000000000000000000000000000000000000044","start":"1790900000","expiry":"1791000000","tick":"4000","group":"0x0000000000000000000000000000000000000000000000000000000000000001","callback":"0x0000000000000000000000000000000000000000","callbackData":"0x","receiverIfMakerIsSeller":"0x0000000000000000000000000000000000000044","ratifier":"0x0000000000000000000000000000000000000055","reduceOnly":false,"maxUnits":"1000000000","maxAssets":"0","maxCollateral":"0"}
        """);
    }
    @Test void hashMatchesSolidityAndTypescript() throws Exception {
        assertEquals("0x4d45dd5da20cc9bf4c73218c60b81a96f9ce6fa95bdcea2e7faaca1c044daefc",OfferCodec.hashOffer(vector()));
        assertNotEquals(OfferCodec.hashOffer(vector()),OfferCodec.hashOffer(vector().put("tick","4001")));
    }
    @Test void borrowerCapMatchesIndependentViemAndSolidity() throws Exception {
        assertEquals("0xf4882c3f0d5df5d89b80a2a8b6ef9d8ea5c3c3dc5c2e4726475db794652cef82",OfferCodec.hashOffer(vector().put("buy",false).put("maxCollateral","2500000")));
    }
    @Test void collateralCapIsSignedAndRequired() throws Exception {
        var offer=vector();
        assertNotEquals(OfferCodec.hashOffer(offer),OfferCodec.hashOffer(offer.deepCopy().put("maxCollateral","1")));
        offer.remove("maxCollateral");
        assertThrows(IllegalArgumentException.class,()->OfferCodec.hashOffer(offer));
    }
    @Test void rejectsNegativeFractionalAndOverflowingAmounts() {
        for(String invalid:new String[]{"-1","1.2","1e6","01",java.math.BigInteger.TWO.pow(256).toString()})
            assertThrows(IllegalArgumentException.class,()->OfferCodec.uint(invalid));
    }
    @Test void calldataMatchesIndependentViemEncoding() throws Exception {
        var offer=vector();
        var data=OfferCodec.ratifierData(offer,"0x"+"11".repeat(32)+"22".repeat(32)+"1b");
        assertEquals("0x5361ef97938bf84e59481dc93ee9b6f35e360a78b0326d250a67c3f7e284ee73",org.web3j.crypto.Hash.sha3(data));
        assertEquals("0xc3218cc748cc2f82abed04ebb175aed43cac3f18e1e6ffd3a4fb41fd06d98fd8",org.web3j.crypto.Hash.sha3(OfferCodec.ratifyCall(offer,data)));
    }
}
