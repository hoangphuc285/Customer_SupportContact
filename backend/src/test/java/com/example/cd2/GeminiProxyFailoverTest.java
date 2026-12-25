package com.example.cd2;

import com.example.cd2.controller.GeminiProxyController;
import com.example.cd2.service.GeminiKeyPoolService;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class GeminiProxyFailoverTest {

    @Test
    void rotatesAndFailsOverOn429And503ToBackupKey() throws Exception {
        List<String> seenKeys = new ArrayList<>();
        HttpServer mockUpstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockUpstream.createContext("/v1beta/", exchange -> {
            String key = exchange.getRequestHeaders().getFirst("x-goog-api-key");
            seenKeys.add(key);
            byte[] resp;
            int status;
            if ("AIzaSyKeyPrimary11111".equals(key)) {
                status = 429;
                resp = "{\"error\":{\"code\":429,\"message\":\"Quota exceeded\"}}".getBytes(StandardCharsets.UTF_8);
            } else if ("AIzaSyKeyBackup22222".equals(key)) {
                status = 503;
                resp = "{\"error\":{\"code\":503,\"message\":\"Model overloaded\"}}".getBytes(StandardCharsets.UTF_8);
            } else {
                status = 200;
                resp = "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"ok-from-key-3\"}]}}]}".getBytes(StandardCharsets.UTF_8);
            }
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, resp.length);
            exchange.getResponseBody().write(resp);
            exchange.close();
        });
        mockUpstream.start();

        try {
            int port = mockUpstream.getAddress().getPort();
            GeminiKeyPoolService pool = new GeminiKeyPoolService(
                    "AIzaSyKeyPrimary11111",
                    "AIzaSyKeyBackup22222, AIzaSyKeyBackup33333",
                    65, 20, 600);
            assertEquals(3, pool.size());

            GeminiProxyController controller = new GeminiProxyController(
                    pool, "n8n-secret-test", "http://127.0.0.1:" + port, 10);

            // 1. Unauthorized caller must be blocked (401)
            MockHttpServletRequest unauthReq = new MockHttpServletRequest("GET", "/api/gemini-proxy/v1beta/models");
            ResponseEntity<byte[]> unauthRes = controller.proxyGemini(unauthReq);
            assertEquals(401, unauthRes.getStatusCode().value());

            // 2. Authorized request hits key#1 (429) -> key#2 (503) -> key#3 (200)
            MockHttpServletRequest okReq = new MockHttpServletRequest(
                    "POST", "/api/gemini-proxy/v1beta/models/gemini-2.5-flash:generateContent");
            okReq.addHeader("x-goog-api-key", "n8n-secret-test");
            okReq.setContentType("application/json");
            okReq.setContent("{\"contents\":[]}".getBytes(StandardCharsets.UTF_8));

            ResponseEntity<byte[]> res = controller.proxyGemini(okReq);
            assertEquals(200, res.getStatusCode().value());
            assertTrue(new String(res.getBody(), StandardCharsets.UTF_8).contains("ok-from-key-3"));
            assertEquals("#3", res.getHeaders().getFirst("X-Gemini-Key-Slot"));
            assertEquals("2", res.getHeaders().getFirst("X-Gemini-Failover-Count"));
            assertEquals(List.of("AIzaSyKeyPrimary11111", "AIzaSyKeyBackup22222", "AIzaSyKeyBackup33333"), seenKeys);

            // 3. Subsequent request skips cooling keys #1 & #2 and goes directly to healthy key #3
            seenKeys.clear();
            MockHttpServletRequest secondReq = new MockHttpServletRequest("GET", "/api/gemini-proxy/v1beta/models");
            secondReq.setQueryString("pageSize=1&key=AIzaSyKeyPrimary11111");
            secondReq.setParameter("key", "AIzaSyKeyPrimary11111");
            ResponseEntity<byte[]> res2 = controller.proxyGemini(secondReq);
            assertEquals(200, res2.getStatusCode().value());
            assertEquals(List.of("AIzaSyKeyBackup33333"), seenKeys);
            assertEquals("0", res2.getHeaders().getFirst("X-Gemini-Failover-Count"));

            // 4. Snapshot shows 1 healthy, 2 cooldown, never exposes raw keys
            var snap = pool.getStatusSnapshot();
            assertEquals(3, snap.get("totalKeys"));
            assertEquals(1, snap.get("healthyKeys"));
            assertEquals(2, snap.get("cooldownKeys"));
            assertFalse(snap.toString().contains("AIzaSyKeyPrimary11111"));

            // 5. Reset restores all 3 healthy
            pool.resetAllCooldowns();
            assertEquals(3, pool.getStatusSnapshot().get("healthyKeys"));
        } finally {
            mockUpstream.stop(0);
        }
    }
}
