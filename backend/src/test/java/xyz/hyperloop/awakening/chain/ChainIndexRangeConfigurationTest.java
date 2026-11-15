package xyz.hyperloop.awakening.chain;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ChainIndexRangeConfigurationTest {
    @Test void configuredRangeCatchesUpWithoutSkippingBlocks() throws Exception {
        var rpc=mock(ChainGateway.class);
        var repo=mock(ChainReadRepository.class);
        var manager=mock(PlatformTransactionManager.class);
        var manifest=mock(DeploymentManifest.class);
        when(manifest.chainId()).thenReturn(421614L);
        when(manifest.startBlock()).thenReturn(100L);
        when(manifest.address(anyString())).thenReturn("core");
        when(manager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        when(rpc.chainId()).thenReturn(421614L);
        when(rpc.blockNumber()).thenReturn(300112L);
        var json=new ObjectMapper();
        when(rpc.request(eq("eth_getBlockByNumber"),any())).thenReturn(json.readTree("{\"hash\":\"stable\",\"parentHash\":\"parent\"}"));
        var ranges=new ArrayList<long[]>();
        when(rpc.request(eq("eth_getLogs"),any())).thenAnswer(call->{
            var filter=(Map<?,?>)((List<?>)call.getArgument(1)).getFirst();
            ranges.add(new long[]{ChainGateway.integer((String)filter.get("fromBlock")).longValueExact(),ChainGateway.integer((String)filter.get("toBlock")).longValueExact()});
            return json.readTree("[]");
        });
        try(var context=new AnnotationConfigApplicationContext()) {
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("test",Map.of("awakening.indexer.block-range","100000")));
            context.refresh();
            var config=new ChainConfiguration();
            context.getAutowireCapableBeanFactory().autowireBean(config);
            config.chainEventIndexer(rpc,repo,manager,manifest).sync();
            assertArrayEquals(new long[]{100,100099},ranges.getFirst());
            assertArrayEquals(new long[]{300100,300100},ranges.getLast());
            assertEquals(4,ranges.size());
            verify(repo).setCursor(300100,"stable");
        }
    }
}
