alter table accounts add column revision integer not null default 0;

-- A class has one primary slot and can meet again during the week.
create table meetings (
 id varchar(36) primary key,
 offering varchar(36) not null references offerings,
 weekday int not null check(weekday between 1 and 7),
 starts varchar(5) not null, ends varchar(5) not null,
 room varchar(60) not null
);
create index meetings_class on meetings(offering);
create view timetable as
 select id as offering_id, id as slot_id, section_id, course, faculty, weekday, starts, ends, room from offerings
 union all
 select o.id, m.id, o.section_id, o.course, o.faculty, m.weekday, m.starts, m.ends, m.room
 from meetings m join offerings o on m.offering=o.id;
