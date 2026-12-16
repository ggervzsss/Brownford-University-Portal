create table programs (
 id varchar(24) primary key, name varchar(140) not null unique
);
create table accounts (
 id varchar(48) primary key, name varchar(100) not null,
 email varchar(150) not null unique, password_hash varchar(100) not null,
 kind varchar(12) not null check(kind in ('ADMIN','FACULTY','STUDENT')),
 program varchar(24) references programs, phone varchar(30), address varchar(240),
 active boolean not null default true,
 check ((kind='STUDENT') = (program is not null))
);
create table curricula (
 id varchar(36) primary key, program varchar(24) not null references programs,
 effective int not null, name varchar(140) not null, unique(program,effective)
);
create table courses (
 id varchar(24) primary key, name varchar(140) not null, units int not null check(units between 1 and 12),
 prerequisite varchar(24) references courses, corequisite varchar(24) references courses,
 check(id <> prerequisite and id <> corequisite)
);
create table plan (
 id varchar(36) primary key, curriculum varchar(36) not null references curricula,
 course varchar(24) not null references courses, level_no int not null, semester int not null,
 unique(curriculum,course)
);
create table sections (
 id varchar(36) primary key, curriculum varchar(36) not null references curricula,
 academic_year int not null, level_no int not null, semester int not null,
 capacity int not null, active boolean not null
);
create table offerings (
 id varchar(36) primary key, section_id varchar(36) not null references sections,
 course varchar(24) not null references courses, faculty varchar(48) not null references accounts,
 weekday int not null, starts varchar(5) not null, ends varchar(5) not null, room varchar(60) not null,
 unique(section_id,course)
);
create table enrollments (
 id varchar(36) primary key, student varchar(48) not null references accounts,
 section_id varchar(36) not null references sections, status varchar(20) not null
 check(status in ('PENDING','APPROVED','DECLINED','COMPLETED')),
 created timestamp with time zone default current_timestamp not null
);
create index student_history on enrollments(student, created);
create index section_roster on enrollments(section_id, status);
create table registrations (
 id varchar(36) primary key, enrollment varchar(36) not null references enrollments,
 offering varchar(36) not null references offerings, midterm varchar(6), finals varchar(6),
 result varchar(6), unique(enrollment,offering)
);
create table notices (
 id varchar(36) primary key, recipient varchar(48) not null references accounts,
 message varchar(300) not null, page varchar(30) not null, seen boolean default false not null,
 created timestamp with time zone default current_timestamp not null
);
create index inbox on notices(recipient,created);
create table events (
 id varchar(36) primary key, actor varchar(48) not null, message varchar(300) not null,
 created timestamp with time zone default current_timestamp not null
);
-- Serialize catalog edits with enrollment decisions across application instances.
create table registry_lock (id integer primary key);
insert into registry_lock values(1);
