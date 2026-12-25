package com.example.cd2.controller;

import com.example.cd2.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.nio.file.Path;
import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class FileUploadSecurityTest {

    private static final byte[] PNG_HEADER = new byte[]{
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D
    };

    @Test
    void serveUpload_blocksAnonymousWithoutValidSignature(@TempDir Path tempDir) throws Exception {
        FileUploadController ctrl = new FileUploadController(tempDir.toString(), "test-upload-secret-32-chars-minimum!");
        MockMultipartFile file = new MockMultipartFile("file", "proof.png", "image/png", PNG_HEADER);

        var uploaded = ctrl.uploadEvidence(file);
        String filename = uploaded.getBody().get("filename").toString();
        String signedUrl = uploaded.getBody().get("url").toString();
        long exp = Long.parseLong(uploaded.getBody().get("expiresAt").toString());
        assertTrue(signedUrl.contains("?exp=" + exp + "&sig="));

        // 1. Bare unauthenticated request -> 401
        ApiException ex1 = assertThrows(ApiException.class, () -> ctrl.serveUpload(filename, null, null, null));
        assertEquals(HttpStatus.UNAUTHORIZED, ex1.getStatus());

        // 2. Anonymous token + tampered signature -> 401
        var anon = new AnonymousAuthenticationToken("k", "anon", List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS")));
        ApiException ex2 = assertThrows(ApiException.class, () -> ctrl.serveUpload(filename, exp, "0".repeat(64), anon));
        assertEquals(HttpStatus.UNAUTHORIZED, ex2.getStatus());

        // 3. Expired valid signature -> 401
        long pastExp = Instant.now().getEpochSecond() - 10;
        String expiredSig = ctrl.signFilename(filename, pastExp);
        ApiException ex3 = assertThrows(ApiException.class, () -> ctrl.serveUpload(filename, pastExp, expiredSig, null));
        assertEquals(HttpStatus.UNAUTHORIZED, ex3.getStatus());

        // 4. Valid non-expired signed URL -> 200 + private cache
        String validSig = ctrl.signFilename(filename, exp);
        var okSigned = ctrl.serveUpload(filename, exp, validSig, null);
        assertEquals(HttpStatus.OK, okSigned.getStatusCode());
        assertTrue(String.valueOf(okSigned.getHeaders().getCacheControl()).contains("private"));

        // 5. Authenticated user without query params -> 200
        var authed = new UsernamePasswordAuthenticationToken("user@example.com", "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER")));
        var okAuth = ctrl.serveUpload(filename, null, null, authed);
        assertEquals(HttpStatus.OK, okAuth.getStatusCode());
    }
}
