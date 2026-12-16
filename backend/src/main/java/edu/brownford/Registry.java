package edu.brownford;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

@Repository
public class Registry {
  private final JdbcTemplate db;

  Registry(JdbcTemplate db) {
    this.db = db;
  }

  public int update(String sql, Object... args) {
    return db.update(sql, args);
  }

  public static String id() {
    return UUID.randomUUID().toString();
  }

  public static void require(boolean ok, String message) {
    if (!ok) throw new ResponseStatusException(HttpStatus.CONFLICT, message);
  }

  public void lock() {
    db.queryForObject("select id from registry_lock where id=1 for update", Integer.class);
  }

  public int count(String sql, Object... args) {
    return db.queryForObject(sql, Integer.class, args);
  }

  public List<Map<String, Object>> rows(String sql, Object... args) {
    return db.queryForList(sql, args);
  }

  public Map<String, Object> one(String sql, Object... args) {
    var found = rows(sql, args);
    if (found.size() != 1)
      throw new ResponseStatusException(
          HttpStatus.NOT_FOUND, "Record unavailable. Refresh and try again.");
    return found.getFirst();
  }

  public void event(String actor, String message) {
    audit(actor, "ACCOUNT", "accounts", actor, message, null);
  }

  public void audit(
      String actor, String category, String entity, String record, String message, String reason) {
    update(
        "insert into events(id,actor,actor_role,category,entity,record_id,message,reason)"
            + " values(?,?,coalesce((select kind from accounts where id=?),'SYSTEM'),?,?,?,?,?)",
        id(),
        actor,
        actor,
        category,
        entity,
        record,
        message,
        reason);
  }

  public void notifyUser(String recipient, String message, String page) {
    notifyUser(recipient, message, page, null);
  }

  public void notifyUser(String recipient, String message, String page, String record) {
    if (recipient != null)
      update(
          "insert into notices(id,recipient,message,page,category,record_id) values(?,?,?,?,?,?)",
          id(),
          recipient,
          message,
          page,
          page.toUpperCase(Locale.ROOT),
          record);
  }

  public void broadcast(String kind, String message, String page, String record) {
    for (var row : rows("select id from accounts where active and kind=?", kind))
      notifyUser((String) row.get("id"), message, page, record);
  }

  public void persist(String table, String key, boolean editing, String fields, Object... values) {
    // All identifiers come from static domain constants. Bind only data from requests.
    var args = new ArrayList<>(Arrays.asList(values));
    args.add(key);
    var sql =
        editing
            ? "update " + table + " set " + fields.replace(",", "=?,") + "=? where id=?"
            : "insert into "
                + table
                + "("
                + fields
                + ",id) values("
                + "?,".repeat(values.length)
                + "?)";
    require(update(sql, args.toArray()) == 1, "Record unavailable. Refresh and try again.");
  }

  public record Page(List<Map<String, Object>> items, int total, int page, int size) {}

  public Page page(
      Map<String, String> params,
      String sql,
      String search,
      String sorts,
      String filters,
      Object... bind) {
    var where = new StringBuilder(" from (" + sql + ") scoped where true");
    var args = new ArrayList<>(Arrays.asList(bind));
    var q = params.getOrDefault("q", "").trim().toLowerCase(Locale.ROOT);
    if (!q.isBlank()) {
      where.append(" and (");
      var terms = new StringJoiner(" or ");
      for (String field : search.split(",")) {
        terms.add("lower(cast(" + field + " as varchar)) like ?");
        args.add("%" + q + "%");
      }
      where.append(terms).append(")");
    }
    for (String field : filters.split(",")) {
      String value = params.get(field);
      if (value != null && !value.isBlank() && !field.isEmpty()) {
        where.append(" and lower(cast(" + field + " as varchar))=lower(?)");
        args.add(value);
      }
    }
    int size = number(params.get("size"), 25, 150), index = number(params.get("page"), 1, 1000000);
    var allowed = Arrays.asList(sorts.split(","));
    String sort = params.get("sort");
    if (!allowed.contains(sort)) sort = allowed.getFirst();
    String order =
        " order by " + sort + ("desc".equals(params.get("dir")) ? " desc" : " asc") + ",id";
    var total = count("select count(*)" + where, args.toArray());
    args.add(size);
    args.add((index - 1) * size);
    return new Page(
        rows("select *" + where + order + " limit ? offset ?", args.toArray()), total, index, size);
  }

  private int number(String s, int fallback, int max) {
    try {
      return Math.clamp(Integer.parseInt(s), 1, max);
    } catch (NumberFormatException e) {
      return fallback;
    }
  }
}
