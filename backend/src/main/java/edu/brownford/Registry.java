package edu.brownford;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

@Repository
class Registry {
  private final JdbcTemplate db;

  Registry(JdbcTemplate db) {
    this.db = db;
  }

  int update(String sql, Object... args) {
    return db.update(sql, args);
  }

  static String id() {
    return UUID.randomUUID().toString();
  }

  static void require(boolean ok, String message) {
    if (!ok) throw new ResponseStatusException(HttpStatus.CONFLICT, message);
  }

  void lock() {
    db.queryForObject("select id from registry_lock where id=1 for update", Integer.class);
  }

  int count(String sql, Object... args) {
    return db.queryForObject(sql, Integer.class, args);
  }

  List<Map<String, Object>> rows(String sql, Object... args) {
    return db.queryForList(sql, args);
  }

  Map<String, Object> one(String sql, Object... args) {
    var found = rows(sql, args);
    if (found.size() != 1)
      throw new ResponseStatusException(
          HttpStatus.NOT_FOUND, "Record unavailable. Refresh and try again.");
    return found.getFirst();
  }

  void event(String actor, String message) {
    db.update("insert into events(id,actor,message) values(?,?,?)", id(), actor, message);
  }

  void notifyUser(String recipient, String message, String page) {
    db.update(
        "insert into notices(id,recipient,message,page) values(?,?,?,?)",
        id(),
        recipient,
        message,
        page);
  }
}
