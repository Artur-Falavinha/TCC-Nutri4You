package com.nutri4you.backend.config;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfigurationSource;
import com.nutri4you.backend.security.SecurityFilter;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final SecurityFilter securityFilter;
    private final CorsConfigurationSource corsConfigurationSource;

    public SecurityConfig(SecurityFilter securityFilter, CorsConfigurationSource corsConfigurationSource) {
        this.securityFilter = securityFilter;
        this.corsConfigurationSource = corsConfigurationSource;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex.authenticationEntryPoint(
                        (request, response, authException) ->
                                response.sendError(HttpServletResponse.SC_UNAUTHORIZED)))
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/auth/confirmar-email").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/confirmar-email").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/recuperar-senha").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/redefinir-senha").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/cadastros/iniciar", "/api/v1/cadastros/confirmar",
                                "/api/v1/cadastros/acompanhar").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/pacientes/autocadastro").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/nutricionistas/autocadastro").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/nutricionistas/cadastro").hasRole("NUTRICIONISTA")
                        .requestMatchers("/api/v1/nutricionistas/me/perfil").hasRole("NUTRICIONISTA")
                        .requestMatchers(HttpMethod.GET, "/api/v1/health").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/privacidade/termos", "/api/v1/privacidade/termos/*").permitAll()
                        .requestMatchers("/error").permitAll()
                        .requestMatchers("/api/v1/gestao-pacientes/**").hasRole("NUTRICIONISTA")
                        .requestMatchers("/api/v1/agenda-nutricionista/**").hasRole("NUTRICIONISTA")
                        .requestMatchers("/api/v1/agenda/notificacoes", "/api/v1/usuarios/me/lembretes-consulta",
                                "/api/v1/usuarios/me/notificacoes-planos", "/api/v1/usuarios/me/notificacoes-exames")
                        .hasRole("PACIENTE")
                        .requestMatchers("/api/v1/dashboard/**").hasRole("NUTRICIONISTA")
                        .anyRequest().authenticated())
                .addFilterBefore(securityFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }
    
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
