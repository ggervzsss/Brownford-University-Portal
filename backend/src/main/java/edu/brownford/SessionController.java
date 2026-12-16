package edu.brownford;

import static edu.brownford.Registry.require;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class SessionController {
  final Registry r;
  final BCryptPasswordEncoder encoder;

  @Value("${portal.demo}")
  boolean demo;

  SessionController(Registry r, BCryptPasswordEncoder encoder) {
    this.r = r;
    this.encoder = encoder;
  }

  @GetMapping("/session")
  Map<String, Object> session(Principal p, CsrfToken csrf) {
    return Map.of("authenticated", p != null, "token", csrf.getToken(), "demo", demo);
  }

  @GetMapping("/me")
  Map<String, Object> me(Principal p) {
    return r.one(edu.brownford.people.People.PROFILE + " where a.id=?", p.getName());
  }

  record Profile(@Size(max = 30) String phone, @Size(max = 240) String address) {}

  @PutMapping("/profile")
  @Transactional
  void profile(Principal p, @Valid @RequestBody Profile form) {
    r.update(
        "update accounts set phone=?,address=? where id=?",
        form.phone(),
        form.address(),
        p.getName());
    r.event(p.getName(), "Updated contact details");
  }

  record Password(@NotBlank String current, @NotBlank @Size(min = 12, max = 64) String password) {}

  @PutMapping("/password")
  @Transactional
  void password(Principal p, @Valid @RequestBody Password form) {
    var hash =
        (String)
            r.one("select password_hash from accounts where id=? for update", p.getName())
                .get("password_hash");
    require(encoder.matches(form.current(), hash), "Current password is incorrect.");
    require(
        form.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 72,
        "Password exceeds 72 bytes.");
    r.update(
        "update accounts set password_hash=?,revision=revision+1 where id=?",
        encoder.encode(form.password()),
        p.getName());
    r.event(p.getName(), "Changed password");
    r.notifyUser(p.getName(), "Your password was changed.", "profile");
  }
}
