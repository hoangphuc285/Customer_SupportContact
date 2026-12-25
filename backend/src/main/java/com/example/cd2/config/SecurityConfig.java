package com.example.cd2.config;

import com.example.cd2.security.ApiKeyAuthFilter;
import com.example.cd2.security.JwtAuthFilter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    private static final Logger log = LoggerFactory.getLogger(SecurityConfig.class);
    private static final java.util.Set<String> DEFAULT_N8N_KEYS = java.util.Set.of(
            "change-this-n8n-api-key", "n8n-super-secret-key-2026");
    private static final String DEFAULT_JWT_SECRET = "change-this-secret-key-at-least-32-characters-long";

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /** JwtAuthFilter chi chay trong chuoi bao mat, khong dang ky them o tang servlet. */
    @Bean
    public FilterRegistrationBean<JwtAuthFilter> jwtFilterRegistration(JwtAuthFilter filter) {
        FilterRegistrationBean<JwtAuthFilter> reg = new FilterRegistrationBean<>(filter);
        reg.setEnabled(false);
        return reg;
    }

    @Bean
    public org.springframework.web.cors.CorsConfigurationSource corsConfigurationSource(
            @Value("${app.cors.allowed-origins:http://localhost:3000,http://127.0.0.1:3000}") String allowedOriginsCsv) {
        org.springframework.web.cors.CorsConfiguration configuration = new org.springframework.web.cors.CorsConfiguration();
        java.util.List<String> origins = java.util.Arrays.stream(allowedOriginsCsv.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
        configuration.setAllowedOrigins(origins);
        configuration.setAllowedMethods(java.util.List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(java.util.List.of("*"));
        configuration.setAllowCredentials(true);
        org.springframework.web.cors.UrlBasedCorsConfigurationSource source = new org.springframework.web.cors.UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, JwtAuthFilter jwtFilter,
                                           org.springframework.web.cors.CorsConfigurationSource corsConfigurationSource,
                                           @Value("${app.n8n.api-key}") String n8nApiKey,
                                           @Value("${app.jwt.secret}") String jwtSecret,
                                           @Value("${spring.profiles.active:}") String activeProfiles) throws Exception {
        boolean isProd = java.util.Arrays.stream(activeProfiles.split(","))
                .map(String::trim)
                .anyMatch(p -> p.equalsIgnoreCase("prod") || p.equalsIgnoreCase("production"));
        boolean defaultN8n = n8nApiKey == null || n8nApiKey.isBlank() || DEFAULT_N8N_KEYS.contains(n8nApiKey);
        boolean defaultJwt = jwtSecret == null || jwtSecret.length() < 32 || DEFAULT_JWT_SECRET.equals(jwtSecret);
        if (defaultN8n || defaultJwt) {
            if (isProd) {
                throw new IllegalStateException("Refusing to start in prod profile with default/weak N8N_API_KEY or JWT_SECRET.");
            }
            if (defaultN8n) {
                log.warn("N8N_API_KEY đang là giá trị mặc định - hãy đổi trước khi triển khai thật.");
            }
            if (defaultJwt) {
                log.warn("JWT_SECRET đang là giá trị mặc định hoặc ngắn hơn 32 ký tự - hãy đổi trước khi triển khai thật.");
            }
        }
        ApiKeyAuthFilter apiKeyFilter = new ApiKeyAuthFilter(n8nApiKey);

        http
            .cors(cors -> cors.configurationSource(corsConfigurationSource))
            .csrf(csrf -> csrf.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.POST,
                        "/api/auth/register", "/api/auth/register/verify", "/api/auth/register/resend",
                        "/api/auth/login", "/api/auth/refresh").permitAll()
                .requestMatchers("/actuator/health", "/error").permitAll()
                // Internal Gemini Key Failover Proxy (controller verifies N8N_API_KEY or configured Gemini key)
                .requestMatchers("/api/gemini-proxy/**").permitAll()
                .requestMatchers("/api/payments/**").hasAnyRole("N8N", "ADMIN")
                .requestMatchers("/api/n8n/**").hasRole("N8N")
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                // Public Help Center read-only, policy summary, signed evidence files (verified in FileUploadController) & guest live-chat endpoints
                .requestMatchers(HttpMethod.GET, "/api/portal/kb-documents", "/api/portal/stats", "/api/portal/policies", "/api/uploads/**").permitAll()
                .requestMatchers("/api/chat/start", "/api/chat/send", "/api/chat/history/**", "/api/chat/escalate").permitAll()
                .requestMatchers("/api/chat/staff/**", "/api/chat/message").hasAnyRole("ADMIN", "MANAGER", "TEAM_LEAD", "AGENT", "TECHNICIAN", "LEGAL", "N8N")
                // Internal operations & legacy route aliases protected by staff roles / N8N API key
                .requestMatchers(
                        "/api/staff/**", "/api/support/**", "/api/customers/**", "/api/agent/**", "/api/reports/**",
                        "/api/sla/**", "/api/escalation/**",
                        "/api/portal/staff/**", "/api/portal/warranty-cases/**", "/api/portal/departments/**",
                        "/api/portal/qa/**", "/api/portal/reports/**", "/api/portal/improvement-tasks",
                        "/api/qa/**", "/api/improvement-tasks",
                        "/api/tickets/*/logs", "/api/tickets/response",
                        "/api/tickets/*/auto-route", "/api/tickets/auto-route-all",
                        "/api/notifications/trigger"
                ).hasAnyRole("ADMIN", "MANAGER", "TEAM_LEAD", "AGENT", "TECHNICIAN", "LEGAL", "N8N")
                .requestMatchers("/api/notifications/events").hasAnyRole("N8N", "ADMIN")
                // Portal endpoints require authentication (customer or staff/admin)
                .requestMatchers("/api/portal/**").authenticated()
                .anyRequest().authenticated())
            .addFilterBefore(apiKeyFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }
}
