package edu.brownford;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import org.springframework.context.annotation.*;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
class Security {
  @Bean
  BCryptPasswordEncoder encoder() {
    return new BCryptPasswordEncoder(11);
  }

  @Bean
  UserDetailsService users(Registry r) {
    return login -> {
      var users =
          r.rows(
              "select * from accounts where lower(id)=lower(?) or lower(email)=lower(?)",
              login.trim(),
              login.trim());
      if (users.size() != 1) throw new UsernameNotFoundException("Unknown account");
      var a = users.getFirst();
      return User.withUsername((String) a.get("id"))
          .roles((String) a.get("kind"))
          .password((String) a.get("password_hash"))
          .disabled(!((boolean) a.get("active")))
          .build();
    };
  }

  @Bean
  SecurityFilterChain chain(HttpSecurity http, Registry r) throws Exception {
    return http.authorizeHttpRequests(
            auth ->
                auth.requestMatchers("/api/session", "/api/login", "/actuator/health", "/error")
                    .permitAll()
                    .requestMatchers("/api/admin/**")
                    .hasRole("ADMIN")
                    .requestMatchers("/api/faculty/**")
                    .hasRole("FACULTY")
                    .requestMatchers("/api/student/**")
                    .hasRole("STUDENT")
                    .anyRequest()
                    .authenticated())
        .formLogin(
            form ->
                form.loginProcessingUrl("/api/login")
                    .successHandler(
                        (req, res, user) -> {
                          req.getSession()
                              .setAttribute(
                                  "revision",
                                  r.one("select revision from accounts where id=?", user.getName())
                                      .get("revision"));
                          r.event(user.getName(), "Signed in");
                          res.setStatus(204);
                        })
                    .failureHandler((req, res, error) -> res.setStatus(401)))
        .logout(
            logout ->
                logout
                    .logoutUrl("/api/logout")
                    .logoutSuccessHandler((req, res, user) -> res.setStatus(204)))
        .exceptionHandling(
            errors -> errors.authenticationEntryPoint((req, res, e) -> res.setStatus(401)))
        .addFilterBefore(
            new OncePerRequestFilter() {
              protected void doFilterInternal(
                  HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                  throws IOException, ServletException {
                var auth = SecurityContextHolder.getContext().getAuthentication();
                if (auth != null
                    && auth.getPrincipal() instanceof UserDetails
                    && r.count(
                            "select count(*) from accounts where id=? and active=true and"
                                + " revision=?",
                            auth.getName(),
                            java.util.Objects.requireNonNullElse(
                                req.getSession().getAttribute("revision"), 0))
                        == 0) {
                  if (req.getSession(false) != null) req.getSession().invalidate();
                  res.setStatus(401);
                  return;
                }
                chain.doFilter(req, res);
              }
            },
            AuthorizationFilter.class)
        .build();
  }
}
