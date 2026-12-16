alter table programs add column duration int default 4 not null check(duration between 1 and 8);
alter table programs add column required_units int check(required_units between 1 and 999);
alter table programs add column status varchar(12) default 'ACTIVE' not null check(status in ('ACTIVE','INACTIVE','ARCHIVED'));
alter table curricula add column status varchar(12) default 'ACTIVE' not null check(status in ('ACTIVE','DRAFT','RETIRED'));
alter table curricula add column description varchar(600);
alter table curricula add column target_units int;
alter table courses add column status varchar(12) default 'ACTIVE' not null check(status in ('ACTIVE','INACTIVE','ARCHIVED'));
create table dependencies (
  course varchar(24) references courses, needed varchar(24) references courses,
  kind varchar(14) not null check(kind in ('PRIOR','COREQUISITE','CONCURRENT','REVIEW')),
  primary key(course,needed), check(course<>needed)
);
insert into dependencies select id,prerequisite,'PRIOR' from courses where prerequisite is not null;
insert into dependencies select id,corequisite,'COREQUISITE' from courses where corequisite is not null and (prerequisite is null or prerequisite<>corequisite);
alter table courses drop column prerequisite;
alter table courses drop column corequisite;
alter table plan add column mandatory boolean default true not null;
alter table plan add column title varchar(140);
alter table plan add column units int;
update plan set title=(select name from courses where id=plan.course), units=(select units from courses where id=plan.course);
create table plan_rules (
  assignment varchar(36) references plan, needed varchar(24) references courses,
  kind varchar(14) not null check(kind in ('PRIOR','COREQUISITE','CONCURRENT','REVIEW')),
  source_kind varchar(14) not null, primary key(assignment,needed)
);
insert into plan_rules select p.id,d.needed,d.kind,d.kind from dependencies d join plan p on p.course=d.course;

create table terms (
  academic_year int, semester int check(semester between 1 and 4),
  begins date not null, finishes date not null, opens date not null, closes date not null,
  grade_due date not null, closed boolean default false not null,
  minimum_units int default 1 not null, maximum_units int default 30 not null,
  primary key(academic_year,semester),
  check(begins<=finishes and opens<=closes and opens<=finishes and closes<=finishes and grade_due>=begins),
  check(minimum_units>=1 and maximum_units>=minimum_units)
);
-- Old demo sections have no calendar. Retain them with a configurable provisional window.
insert into terms(academic_year,semester,begins,finishes,opens,closes,grade_due)
select distinct academic_year,semester,date '2025-01-01',date '2030-12-31',date '2025-01-01',date '2030-12-31',date '2030-12-31' from sections;
create table calendar_settings (
 id int primary key check(id=1), academic_year int, semester int, allow_review boolean default false not null,
 foreign key(academic_year,semester) references terms
);
insert into calendar_settings(id) values(1);
alter table sections add foreign key(academic_year,semester) references terms;
alter table sections add column archived boolean default false not null;
create index period_sections on sections(academic_year,semester,curriculum);
-- A staffed course may temporarily lose its instructor while retaining meetings and history.
alter table offerings alter column faculty drop not null;
create index workload on offerings(faculty,section_id);
create index roster on registrations(offering,enrollment);

alter table accounts add column username varchar(48);
alter table accounts add column university_id varchar(48);
alter table accounts add column first_name varchar(60);
alter table accounts add column middle_name varchar(60);
alter table accounts add column last_name varchar(60);
alter table accounts add column birth_date date;
alter table accounts add column gender varchar(40);
alter table accounts add column last_login timestamp with time zone;
alter table accounts add column archived boolean default false not null;
alter table accounts add column curriculum varchar(36) references curricula;
alter table accounts add column admission int;
alter table accounts add column level_no int default 1 not null;
alter table accounts add column semester int default 1 not null;
alter table accounts add column pathway varchar(16) default 'REGULAR' not null;
update accounts set username=lower(id),university_id=upper(id);
update accounts set curriculum=coalesce(
 (select s.curriculum from enrollments e join sections s on s.id=e.section_id where e.student=accounts.id and e.status in ('APPROVED','COMPLETED') order by e.created desc limit 1),
 (select c.id from curricula c where c.program=accounts.program order by effective desc limit 1)) where kind='STUDENT';
update accounts set admission=(select effective from curricula where id=accounts.curriculum);
alter table accounts alter column username set not null;
alter table accounts alter column university_id set not null;
alter table accounts add unique(username);
alter table accounts add unique(university_id);
create index people on accounts(kind,active,name);
create sequence university_serial start with 1;

alter table enrollments add column reason varchar(600);
alter table enrollments add column override_reason varchar(600);
alter table enrollments add column requested_by varchar(48);
alter table enrollments add column decided_by varchar(48);
alter table enrollments add column decided_at timestamp with time zone;
alter table enrollments add column curriculum varchar(36) references curricula;
alter table enrollments add column academic_year int;
alter table enrollments add column semester int;
update enrollments set requested_by=student,
 curriculum=(select curriculum from sections where id=enrollments.section_id),
 academic_year=(select academic_year from sections where id=enrollments.section_id),
 semester=(select semester from sections where id=enrollments.section_id);
alter table registrations add column title varchar(140);
alter table registrations add column units int;
alter table registrations add column instructor varchar(48);
alter table registrations add column encoded_by varchar(48) references accounts;
alter table registrations add column encoded_at timestamp with time zone;
alter table registrations add column published_at timestamp with time zone;
alter table registrations add column grade_state varchar(12) default 'DRAFT' not null check(grade_state in ('DRAFT','SUBMITTED','PUBLISHED'));
alter table registrations add column revision int default 0 not null;
alter table registrations add column mid_weight int default 50 not null;
update registrations set
 title=(select c.name from courses c join offerings o on c.id=o.course where o.id=registrations.offering),
 units=(select c.units from courses c join offerings o on c.id=o.course where o.id=registrations.offering),
 instructor=(select faculty from offerings o where o.id=registrations.offering);
update registrations set grade_state='PUBLISHED',encoded_by=instructor where result is not null;
create table corrections (
 id varchar(36) primary key, registration varchar(36) not null references registrations,
 revision int not null, requested_by varchar(48) not null references accounts,
 old_midterm varchar(6), old_finals varchar(6), old_result varchar(6),
 midterm varchar(6) not null, finals varchar(6) not null, result varchar(6) not null,
 reason varchar(600) not null, created timestamp with time zone default current_timestamp not null,
 decision varchar(12) default 'PENDING' not null, reviewer varchar(48), reviewed timestamp with time zone, explanation varchar(600)
);
create table credits (
 id varchar(36) primary key, student varchar(48) references accounts, course varchar(24) references courses,
 units int not null, title varchar(140) not null, reason varchar(600) not null, actor varchar(48) not null,
 created timestamp with time zone default current_timestamp not null, unique(student,course)
);
alter table events add column actor_role varchar(20);
alter table events add column category varchar(40);
alter table events add column entity varchar(40);
alter table events add column record_id varchar(100);
alter table events add column reason varchar(600);
create index audit_filter on events(category,created);
alter table notices add column category varchar(40);
alter table notices add column record_id varchar(100);
alter table notices add column reminder varchar(90);
alter table notices add unique(recipient,reminder);
alter table notices add column removed boolean default false not null;
create index inbox_count on notices(recipient,removed,seen);

