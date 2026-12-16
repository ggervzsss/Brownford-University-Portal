package edu.brownford;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.time.*;
import java.util.*;
import org.springframework.web.filter.OncePerRequestFilter;

// Bounded per-instance burst limiter. The edge also enforces a shared IP limit in production.
class LoginThrottle extends OncePerRequestFilter {
  private final Map<String, ArrayDeque<Instant>> buckets = new LinkedHashMap<>(256, .75f, true);

  synchronized boolean accept(String key, int limit) {
    Instant now = Instant.now();
    var times = buckets.computeIfAbsent(key, k -> new ArrayDeque<>());
    if (buckets.size() > 10000) buckets.remove(buckets.keySet().iterator().next());
    while (!times.isEmpty() && times.peek().isBefore(now.minusSeconds(60))) times.remove();
    if (times.size() >= limit) return false;
    times.add(now);
    return true;
  }

  protected void doFilterInternal(
      HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws IOException, ServletException {
    if ("POST".equals(req.getMethod()) && "/api/login".equals(req.getServletPath())) {
      String login =
          Objects.toString(req.getParameter("username"), "").trim().toLowerCase(Locale.ROOT);
      if (login.length() > 150
          || !accept("ip:" + req.getRemoteAddr(), 80)
          || !accept("login:" + login, 12)) {
        res.setHeader("Retry-After", "60");
        res.setStatus(429);
        return;
      }
    }
    chain.doFilter(req, res);
  }
}
