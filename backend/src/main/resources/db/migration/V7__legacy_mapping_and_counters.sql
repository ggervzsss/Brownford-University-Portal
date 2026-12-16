create table legacy_links (
  source_entity varchar(40) not null,
  source_key varchar(100) not null,
  new_key varchar(100) not null,
  imported timestamp with time zone default current_timestamp not null,
  primary key(source_entity,source_key)
);
create table identifier_counters (
  prefix varchar(1), year_code int, serial_no int default 0 not null,
  primary key(prefix,year_code)
);
insert into identifier_counters(prefix,year_code)
select p.prefix,10*a.digit+b.digit
from (values ('S'),('F'),('A')) p(prefix)
cross join (values (0),(1),(2),(3),(4),(5),(6),(7),(8),(9)) a(digit)
cross join (values (0),(1),(2),(3),(4),(5),(6),(7),(8),(9)) b(digit);
drop sequence university_serial;

