package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

// V1 used a database-generated check name. Resolve it without assuming a particular vendor.
public class V3__Enrollment_lifecycle extends BaseJavaMigration {
  public void migrate(Context context) throws Exception {
    var connection = context.getConnection();
    try (var st = connection.createStatement()) {
      String check;
      try (var rs =
          st.executeQuery(
              """
                 select t.constraint_name from information_schema.table_constraints t
                 join information_schema.check_constraints c on t.constraint_schema=c.constraint_schema and t.constraint_name=c.constraint_name
                 where t.table_schema=current_schema and t.table_name='courses' and lower(c.check_clause) like '%prerequisite%'
              """)) {
        if (!rs.next()) throw new IllegalStateException("Expected V1 course dependency constraint");
        check = rs.getString(1);
      }
      st.execute("alter table courses drop constraint " + st.enquoteIdentifier(check, true));
      String name;
      try (var rs =
          st.executeQuery(
              """
                 select t.constraint_name from information_schema.table_constraints t
                 join information_schema.check_constraints c on t.constraint_schema=c.constraint_schema and t.constraint_name=c.constraint_name
                 where t.table_schema=current_schema and t.table_name='enrollments' and c.check_clause like '%PENDING%'
              """)) {
        if (!rs.next()) throw new IllegalStateException("Expected V1 enrollment state constraint");
        name = rs.getString(1);
      }
      st.execute("alter table enrollments drop constraint " + st.enquoteIdentifier(name, true));
      st.execute(
          "alter table enrollments add constraint enrollment_states check(status in"
              + " ('PENDING','APPROVED','COMPLETED','DECLINED','WITHDRAWN','CANCELLED'))");
    }
  }
}
