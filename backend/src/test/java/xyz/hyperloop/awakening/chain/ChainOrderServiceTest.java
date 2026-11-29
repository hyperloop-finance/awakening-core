package xyz.hyperloop.awakening.chain;
import org.junit.jupiter.api.Test;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class ChainOrderServiceTest {
    @Test void computesIntegerAmountsAndRejectsOverfillOrMissingMakerAllowance() throws Exception {
        var rpc=mock(ChainGateway.class);var repo=mock(ChainReadRepository.class);var verifier=mock(OfferTreeVerifier.class);
        var manifest=DeploymentManifest.load();var offer=OfferCodecTest.vector();
        offer.set("market",manifest.data().path("markets").get(0).path("market"));
        var order=new ObjectMapper().createObjectNode().put("root","root").put("marketId",manifest.data().path("markets").get(0).path("id").asText());order.put("chainId",manifest.chainId()).put("awakeningAddress",manifest.address("Awakening"));
        offer.put("ratifier",manifest.address("EcrecoverRatifier"));order.set("offer",offer);
        when(repo.orders()).thenReturn(List.of(Map.of("id","root","payload",order.toString())));
        when(rpc.blockNumber()).thenReturn(100L);
        when(verifier.verify(any(),eq(100L))).thenReturn(order);
        when(rpc.request(eq("eth_getBlockByNumber"),any())).thenReturn(new ObjectMapper().readTree("{\"timestamp\":\"0x6abf1aa0\"}"));
        when(rpc.call(anyString(),anyString(),eq(100L))).thenReturn("0x"+OfferCodec.uint(0));
        String core=manifest.address("Awakening"),token=offer.path("market").path("loanToken").asText(),maker=offer.path("maker").asText();
        String allowance=ChainProjectionService.selector("allowance(address,address)")+OfferCodec.address(maker)+OfferCodec.address(core);
        String balance=ChainProjectionService.selector("balanceOf(address)")+OfferCodec.address(maker);
        when(rpc.call(token,allowance,100)).thenReturn("0x"+OfferCodec.uint("1000000000"));
        when(rpc.call(token,balance,100)).thenReturn("0x"+OfferCodec.uint("1000000000"));
        String spacing=ChainProjectionService.selector("marketState(bytes32)")+order.path("marketId").asText().substring(2);
        when(rpc.call(core,spacing,100)).thenReturn("0x"+OfferCodec.uint(0).repeat(11)+OfferCodec.uint(4));
        var service=new ChainOrderService(rpc,repo,verifier,manifest);
        var quote=service.quote("root","1000000000","2500000","0x1111111111111111111111111111111111111111");
        assertEquals("995664000",quote.path("buyerAssets").asText());
        assertEquals("995664000",quote.path("sellerAssetsBeforeProtection").asText());
        assertThrows(IllegalArgumentException.class,()->service.quote("root","1000000001","2500001","0x1111111111111111111111111111111111111111"));
        assertThrows(IllegalArgumentException.class,()->service.quote("root","1000000000",null,"0x1111111111111111111111111111111111111111"));
        offer.put("buy",false).put("maxCollateral","2500001");
        String collateralToken=offer.path("market").path("collateralParams").get(0).path("token").asText();
        when(rpc.call(collateralToken,allowance,100)).thenReturn("0x"+OfferCodec.uint("2500001"));
        when(rpc.call(collateralToken,balance,100)).thenReturn("0x"+OfferCodec.uint("2500001"));
        String consumed=ChainProjectionService.selector("consumed(address,bytes32)")+OfferCodec.address(maker)+OfferCodec.bytes32(offer.path("group").asText());
        var first=service.quote("root","500000000",null,"0x1111111111111111111111111111111111111111");
        assertEquals("1250000",first.path("collateral").asText());
        String collateralConsumed=ChainProjectionService.selector("consumedCollateral(address,bytes32)")+OfferCodec.address(maker)+OfferCodec.bytes32(offer.path("group").asText());
        when(rpc.call(core,consumed,100)).thenReturn("0x"+OfferCodec.uint("500000000"));
        when(rpc.call(core,collateralConsumed,100)).thenReturn("0x"+OfferCodec.uint("1250000"));
        var partial=service.quote("root","500000000",null,"0x1111111111111111111111111111111111111111");
        assertEquals("1250001",partial.path("collateral").asText());
        assertEquals(2500001,first.path("collateral").asInt()+partial.path("collateral").asInt());
        assertEquals("1250001",service.quote("root","500000000","1250001","0x1111111111111111111111111111111111111111").path("collateral").asText());
        assertThrows(IllegalArgumentException.class,()->service.quote("root","500000000","1250000","0x1111111111111111111111111111111111111111"));
        assertThrows(IllegalArgumentException.class,()->service.quote("root","500000000","1250002","0x1111111111111111111111111111111111111111"));
        // Cancelling the earlier fill leaves the later fill's rounded-up allocation in the ledger.
        when(rpc.call(core,collateralConsumed,100)).thenReturn("0x"+OfferCodec.uint("1250001"));
        assertEquals("1250000",service.quote("root","500000000",null,"0x1111111111111111111111111111111111111111").path("collateral").asText());
        // A different offer in the same group must not underflow an exhausted collateral budget.
        when(rpc.call(core,collateralConsumed,100)).thenReturn("0x"+OfferCodec.uint("2500002"));
        assertThrows(IllegalArgumentException.class,()->service.quote("root","500000000",null,"0x1111111111111111111111111111111111111111"));
        offer.put("buy",true).put("maxCollateral","0");
        when(rpc.call(core,consumed,100)).thenReturn("0x"+OfferCodec.uint(0));
        when(rpc.call(token,allowance,100)).thenReturn("0x"+OfferCodec.uint(0));
        assertThrows(IllegalArgumentException.class,()->service.quote("root","1000000000","2500000","0x1111111111111111111111111111111111111111"));
    }
    @Test void filtersOldDeploymentLegacyAndMalformedOrders() throws Exception {
        var manifest=DeploymentManifest.load();var repo=mock(ChainReadRepository.class);
        var offer=OfferCodecTest.vector();offer.put("ratifier",manifest.address("EcrecoverRatifier"));
        var order=new ObjectMapper().createObjectNode().put("chainId",manifest.chainId()).put("awakeningAddress",manifest.address("Awakening"));order.set("offer",offer);
        var legacy=order.deepCopy();((com.fasterxml.jackson.databind.node.ObjectNode)legacy.path("offer")).remove("maxCollateral");
        var old=order.deepCopy().put("awakeningAddress","0x1111111111111111111111111111111111111111");
        when(repo.orders()).thenReturn(List.of(Map.of("id","bad","payload","{"),Map.of("id","old","payload",old.toString()),Map.of("id","legacy","payload",legacy.toString()),Map.of("id","current","payload",order.toString())));
        var service=new ChainOrderService(mock(ChainGateway.class),repo,mock(OfferTreeVerifier.class),manifest);
        assertEquals(1,service.list(null).path("orders").size());
        for(String root:List.of("bad","old","legacy"))
            assertThrows(IllegalArgumentException.class,()->service.quote(root,"1",null,"0x1111111111111111111111111111111111111111"));
    }
}
