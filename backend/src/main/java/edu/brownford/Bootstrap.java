package edu.brownford;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
class Bootstrap implements ApplicationRunner {
  private final Registry r;
  private final BCryptPasswordEncoder encoder;

  @Value("${portal.demo}")
  boolean demo;

  @Value("${portal.bootstrap}")
  String password;

  Bootstrap(Registry r, BCryptPasswordEncoder encoder) {
    this.r = r;
    this.encoder = encoder;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    r.lock();
    if (r.count("select count(*) from accounts") > 0) return;
    if (!demo && password.strip().length() < 12)
      throw new IllegalStateException(
          "Set ADMIN_PASSWORD to at least 12 characters on first start, or enable PORTAL_DEMO on a"
              + " disposable database.");
    if (!demo) {
      account("admin", "University Registrar", "ADMIN", password);
      return;
    }
    r.update(
        "insert into programs(id,name) values('BSCS','Bachelor of Science in Computer"
            + " Science')");
    r.update(
        "insert into curricula(id,program,effective,name) values('CS-2025','BSCS',2025,'Computer"
            + " Science 2025')");
    account("admin", "Clara Ramos", "ADMIN", "Brownford!26");
    account("faculty", "Elias Cruz", "FACULTY", "Brownford!26");
    account("F-26-0002", "Anna Lim", "FACULTY", "Brownford!26");
    account("student", "Isabel Santos", "STUDENT", "Brownford!26");
    account("S-26-00002", "Marco Reyes", "STUDENT", "Brownford!26");
    account("S-26-00003", "Ava Garcia", "STUDENT", "Brownford!26");
    account("newstudent", "Luca Flores", "STUDENT", "Brownford!26");
    r.update("update accounts set curriculum='CS-2025',admission=2026 where kind='STUDENT'");
    for (int term = 1; term <= 2; term++)
      r.update(
          "insert into terms(academic_year,semester,begins,finishes,opens,closes,grade_due)"
              + " values(2026,?,date '2025-01-01',date '2030-12-31',date '2025-01-01',date"
              + " '2030-12-31',date '2030-12-31')",
          term);
    r.update("update calendar_settings set allow_review=true,academic_year=2026,semester=1");
    r.update(
        "insert into sections(id,curriculum,academic_year,level_no,semester,capacity,active)"
            + " values('CS-1A','CS-2025',2026,1,1,32,true),('CS-1B','CS-2025',2026,1,1,32,true),('CS-1A-2','CS-2025',2026,1,2,32,true)");
    course("CS101", "Introduction to Computing", 1, 1, "09:00", "10:30", "Lab 201", "faculty");
    course("MTH101", "Discrete Mathematics", 1, 2, "13:00", "14:30", "Room 305", "F-26-0002");
    course("CS102", "Computer Programming", 1, 3, "10:00", "12:00", "Lab 204", "faculty");
    course("GE101", "Purposive Communication", 1, 5, "08:30", "10:00", "Room 102", "F-26-0002");
    course("CS201", "Data Structures", 2, 2, "09:00", "11:00", "Lab 201", "faculty");
    r.update("insert into dependencies values('CS201','CS102','PRIOR')");
    r.update("insert into plan_rules values('CS201','CS102','PRIOR','PRIOR')");
    for (String student : new String[] {"student", "S-26-00002", "S-26-00003"}) {
      String status = student.endsWith("3") ? "PENDING" : "APPROVED";
      r.update(
          "insert into enrollments(id,student,section_id,status) values(?,?,'CS-1A',?)",
          student,
          student,
          status);
      for (String course : new String[] {"CS101", "MTH101", "CS102", "GE101"})
        r.update(
            "insert into registrations(id,enrollment,offering,midterm) values(?,?,?,?)",
            student + course,
            student,
            course,
            course.equals("CS101") ? "1.50" : null);
    }
    r.update(
        "update enrollments set"
            + " requested_by=student,curriculum='CS-2025',academic_year=2026,semester=1");
    r.update(
        "update registrations set units=3,title=(select name from courses where"
            + " id=registrations.offering), instructor=(select faculty from offerings where"
            + " id=registrations.offering)");
    r.notifyUser("student", "Your enrollment in CS-1A was approved.", "enrollment");
    r.notifyUser("student", "The CS101 class schedule is available.", "schedule");
    r.notifyUser("faculty", "Your CS-1A class list is ready.", "classes");
    r.notifyUser("admin", "Ava Garcia requested enrollment in CS-1A.", "enrollments");
    r.event("admin", "Opened CS-1A enrollment");
  }

  private void account(String id, String name, String kind, String password) {
    r.update(
        "insert into"
            + " accounts(id,name,kind,email,program,password_hash,username,university_id,first_name,last_name)"
            + " values(?,?,?,?,?,?,?,?,?,?)",
        id,
        name,
        kind,
        id.toLowerCase(java.util.Locale.ROOT) + "@brownford.example",
        kind.equals("STUDENT") ? "BSCS" : null,
        encoder.encode(password),
        id.toLowerCase(java.util.Locale.ROOT),
        switch (id) {
          case "faculty" -> "F-26-0001";
          case "student" -> "S-26-00001";
          case "newstudent" -> "S-26-00004";
          default -> id.toUpperCase(java.util.Locale.ROOT);
        },
        name.split(" ")[0],
        name.split(" ")[1]);
  }

  private void course(
      String id,
      String name,
      int semester,
      int day,
      String start,
      String end,
      String room,
      String faculty) {
    r.update("insert into courses(id,name,units) values(?,?,3)", id, name);
    r.update(
        "insert into plan(id,curriculum,course,level_no,semester,title,units)"
            + " values(?,'CS-2025',?,1,?,?,3)",
        id,
        id,
        semester,
        name);
    r.update(
        "insert into offerings values(?,?,?,?,?,?,?,?)",
        id,
        semester == 1 ? "CS-1A" : "CS-1A-2",
        id,
        faculty,
        day,
        start,
        end,
        room);
  }
}
