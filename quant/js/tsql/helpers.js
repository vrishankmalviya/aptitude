/* Postgres functions that behave like their T-SQL namesakes. Loaded once per database, into schema tsql. */
const err = (n, msg) => `RAISE EXCEPTION USING ERRCODE = 'T${String(n).padStart(4, '0')}', MESSAGE = ${msg};`;

// CAST to an integer type truncates, and text must hold a whole number.
const ints = [['int', 'int', -2147483648, 2147483647], ['bigint', 'bigint', 0, 0], ['smallint', 'smallint', -32768, 32767], ['tinyint', 'smallint', 0, 255]];
const toInts = ints.map(([name, pg, lo, hi]) => {
  const range = hi ? `IF r NOT BETWEEN ${lo} AND ${hi} THEN ${err(8115, `'Arithmetic overflow error converting expression to data type ${name}.'`)} END IF;` : '';
  const from = (t, e) => `CREATE FUNCTION tsql.to_${name}(v ${t}) RETURNS ${pg} LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ DECLARE r numeric; BEGIN r := ${e}; ${range} RETURN r::${pg}; END $f$;`;
  // a FLOAT is cut before it becomes a decimal, because that step rounds: 0.29 * 100 is 28.999999999999996, and SQL Server makes 28 of it
  return ['int', 'bigint', 'smallint', 'numeric', 'double precision', 'real'].map((t) => from(t, /double|real/.test(t) ? 'pg_catalog.trunc(v)::text::numeric' : 'pg_catalog.trunc(v::numeric)')).join('\n')
    + `CREATE FUNCTION tsql.to_${name}(v timestamp) RETURNS ${pg} LANGUAGE sql IMMUTABLE STRICT AS $f$ SELECT round(extract(epoch FROM v - timestamp '1900-01-01') / 86400)::${pg} $f$;
CREATE FUNCTION tsql.to_${name}(v text) RETURNS ${pg} LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ DECLARE r numeric; BEGIN
  IF btrim(v) IN ('', '-', '+') THEN RETURN 0; END IF;
  IF (v COLLATE "C") !~ '^\\s*[-+]?\\d+\\s*$' THEN ${err(name === 'bigint' ? 8114 : 245, name === 'bigint' ? `'Error converting data type varchar to bigint.'` : `pg_catalog.format('Conversion failed when converting the varchar value ''%s'' to data type ${name}.', v)`)} END IF;
  r := v::numeric; ${range} RETURN r::${pg}; END $f$;`;
}).join('\n');
// The same without the word CAST: a number with decimals that is stored in a whole-number column is cut off, where Postgres would round it.
const cuts = [['int4', 'int'], ['int8', 'bigint'], ['int2', 'smallint']].flatMap(([f, to]) => ['numeric', 'double precision', 'real'].map((from) => `CREATE FUNCTION tsql.cut_${f}(v ${from}) RETURNS ${to} LANGUAGE sql IMMUTABLE STRICT AS 'SELECT pg_catalog.${f}(pg_catalog.trunc(v))';
UPDATE pg_catalog.pg_cast SET castfunc = 'tsql.cut_${f}(${from})'::regprocedure WHERE castsource = '${from}'::regtype AND casttarget = '${to}'::regtype;`)).join('\n');

export const HELPERS = `
CREATE SCHEMA tsql;
CREATE FUNCTION tsql.ctx(k text) RETURNS text LANGUAGE sql STABLE AS $f$ SELECT nullif(current_setting('desk.k' || md5(lower(k)), true), '') $f$;
CREATE COLLATION tsql.ci (provider = icu, locale = 'und@colStrength=secondary', deterministic = false);
CREATE FUNCTION tsql.fail(num int, msg text) RETURNS boolean LANGUAGE plpgsql AS $f$ BEGIN RAISE EXCEPTION USING ERRCODE = 'T' || lpad(num::text, 4, '0'), MESSAGE = msg; END $f$;
${toInts}
${cuts}

/* ---- values as text ---- */
CREATE FUNCTION tsql.str(v text) RETURNS text LANGUAGE sql IMMUTABLE AS 'SELECT v';
CREATE FUNCTION tsql.str(v bigint) RETURNS text LANGUAGE sql IMMUTABLE AS 'SELECT v::text';
CREATE FUNCTION tsql.str(v int) RETURNS text LANGUAGE sql IMMUTABLE AS 'SELECT v::text';
CREATE FUNCTION tsql.str(v smallint) RETURNS text LANGUAGE sql IMMUTABLE AS 'SELECT v::text';
CREATE FUNCTION tsql.str(v numeric) RETURNS text LANGUAGE sql IMMUTABLE AS 'SELECT v::text';
CREATE FUNCTION tsql.str(v double precision) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT AS $f$
DECLARE e int; m numeric; BEGIN
  IF v = 0 THEN RETURN '0'; END IF;
  e := floor(log(abs(v)::numeric));
  m := pg_catalog.round(v::numeric, 5 - e);
  IF abs(m) >= 1000000 OR abs(v) < 0.0001 THEN
    RETURN trim_scale(pg_catalog.round(v::numeric / pg_catalog.power(10::numeric, e), 5))::text || 'e' || CASE WHEN e < 0 THEN '-' ELSE '+' END || lpad(abs(e)::text, 3, '0');
  END IF;
  RETURN trim_scale(m)::text; END $f$;
CREATE FUNCTION tsql.str(v date) RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT to_char(v, 'YYYY-MM-DD') $f$;
CREATE FUNCTION tsql.str(v time) RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT to_char(v, 'HH24:MI:SS.US') || '0' $f$;
CREATE FUNCTION tsql.str(v timestamp) RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT to_char(v, 'YYYY-MM-DD HH24:MI:SS.US') || '0' $f$;
CREATE FUNCTION tsql.str(v timestamptz) RETURNS text LANGUAGE sql STABLE AS $f$ SELECT to_char(v AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US') || '0 +00:00' $f$;
CREATE FUNCTION tsql.str(v uuid) RETURNS text LANGUAGE sql IMMUTABLE AS 'SELECT upper(v::text)';
CREATE FUNCTION tsql.dstyle(v timestamp, s int) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ BEGIN RETURN CASE s
  WHEN 0 THEN to_char(v, 'Mon ') || lpad(extract(day FROM v)::text, 2) || to_char(v, ' YYYY ') || lpad(ltrim(to_char(v, 'HH12'), '0'), 2) || to_char(v, ':MIAM')
  WHEN 100 THEN to_char(v, 'Mon ') || lpad(extract(day FROM v)::text, 2) || to_char(v, ' YYYY ') || lpad(ltrim(to_char(v, 'HH12'), '0'), 2) || to_char(v, ':MIAM')
  WHEN 1 THEN to_char(v, 'MM/DD/YY') WHEN 101 THEN to_char(v, 'MM/DD/YYYY') WHEN 102 THEN to_char(v, 'YYYY.MM.DD') WHEN 103 THEN to_char(v, 'DD/MM/YYYY')
  WHEN 104 THEN to_char(v, 'DD.MM.YYYY') WHEN 105 THEN to_char(v, 'DD-MM-YYYY') WHEN 106 THEN to_char(v, 'DD Mon YYYY') WHEN 107 THEN to_char(v, 'Mon DD, YYYY')
  WHEN 108 THEN to_char(v, 'HH24:MI:SS') WHEN 110 THEN to_char(v, 'MM-DD-YYYY') WHEN 111 THEN to_char(v, 'YYYY/MM/DD') WHEN 112 THEN to_char(v, 'YYYYMMDD')
  WHEN 114 THEN to_char(v, 'HH24:MI:SS:MS') WHEN 23 THEN to_char(v, 'YYYY-MM-DD') WHEN 20 THEN to_char(v, 'YYYY-MM-DD HH24:MI:SS') WHEN 120 THEN to_char(v, 'YYYY-MM-DD HH24:MI:SS')
  WHEN 21 THEN to_char(v, 'YYYY-MM-DD HH24:MI:SS.MS') WHEN 121 THEN to_char(v, 'YYYY-MM-DD HH24:MI:SS.MS') WHEN 25 THEN to_char(v, 'YYYY-MM-DD HH24:MI:SS.MS')
  WHEN 126 THEN to_char(v, 'YYYY-MM-DD"T"HH24:MI:SS') || CASE WHEN extract(milliseconds FROM v)::int % 1000 <> 0 THEN to_char(v, '.MS') ELSE '' END
  ELSE tsql.str(v) END; END $f$;

/* ---- + on strings and dates ---- */
CREATE FUNCTION tsql.cat(a text, b text) RETURNS text LANGUAGE sql IMMUTABLE AS 'SELECT a || b';
CREATE OPERATOR tsql.+ (LEFTARG = text, RIGHTARG = text, FUNCTION = tsql.cat);
CREATE FUNCTION tsql.tadd(a text, b int) RETURNS int LANGUAGE sql IMMUTABLE AS 'SELECT tsql.to_int(a) + b';
CREATE OPERATOR tsql.+ (LEFTARG = text, RIGHTARG = int, FUNCTION = tsql.tadd);
CREATE FUNCTION tsql.addt(a int, b text) RETURNS int LANGUAGE sql IMMUTABLE AS 'SELECT a + tsql.to_int(b)';
CREATE OPERATOR tsql.+ (LEFTARG = int, RIGHTARG = text, FUNCTION = tsql.addt);
CREATE FUNCTION tsql.tnadd(a text, b numeric) RETURNS numeric LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ BEGIN IF NOT pg_input_is_valid(a, 'numeric') THEN ${err(8114, `'Error converting data type varchar to numeric.'`)} END IF; RETURN a::numeric + b; END $f$;
CREATE OPERATOR tsql.+ (LEFTARG = text, RIGHTARG = numeric, FUNCTION = tsql.tnadd);
CREATE FUNCTION tsql.tsadd(a timestamp, b numeric) RETURNS timestamp LANGUAGE sql IMMUTABLE AS $f$ SELECT a + b * interval '1 day' $f$;
CREATE OPERATOR tsql.+ (LEFTARG = timestamp, RIGHTARG = numeric, FUNCTION = tsql.tsadd);
CREATE FUNCTION tsql.tssub(a timestamp, b numeric) RETURNS timestamp LANGUAGE sql IMMUTABLE AS $f$ SELECT a - b * interval '1 day' $f$;
CREATE OPERATOR tsql.- (LEFTARG = timestamp, RIGHTARG = numeric, FUNCTION = tsql.tssub);
CREATE FUNCTION tsql.tsaddi(a timestamp, b int) RETURNS timestamp LANGUAGE sql IMMUTABLE AS $f$ SELECT a + b * interval '1 day' $f$;
CREATE OPERATOR tsql.+ (LEFTARG = timestamp, RIGHTARG = int, FUNCTION = tsql.tsaddi);
CREATE FUNCTION tsql.tssubi(a timestamp, b int) RETURNS timestamp LANGUAGE sql IMMUTABLE AS $f$ SELECT a - b * interval '1 day' $f$;
CREATE OPERATOR tsql.- (LEFTARG = timestamp, RIGHTARG = int, FUNCTION = tsql.tssubi);
CREATE FUNCTION tsql.dclash(a date, b int) RETURNS date LANGUAGE plpgsql IMMUTABLE AS $f$ BEGIN ${err(206, `'Operand type clash: date is incompatible with int'`)} END $f$;
CREATE OPERATOR tsql.+ (LEFTARG = date, RIGHTARG = int, FUNCTION = tsql.dclash);
CREATE OPERATOR tsql.- (LEFTARG = date, RIGHTARG = int, FUNCTION = tsql.dclash);
CREATE FUNCTION tsql.ddclash(a date, b date) RETURNS int LANGUAGE plpgsql IMMUTABLE AS $f$ BEGIN ${err(8117, `'Operand data type date is invalid for subtract operator.'`)} END $f$;
CREATE OPERATOR tsql.- (LEFTARG = date, RIGHTARG = date, FUNCTION = tsql.ddclash);

/* ---- text against a number: the text converts, as in T-SQL ---- */
${[['=', 'eq'], ['<>', 'ne'], ['<', 'lt'], ['>', 'gt'], ['<=', 'le'], ['>=', 'ge']].map(([op, n]) => `CREATE FUNCTION tsql.ti_${n}(a text, b int) RETURNS boolean LANGUAGE sql IMMUTABLE AS 'SELECT tsql.to_int(a) OPERATOR(pg_catalog.${op}) b';
CREATE OPERATOR tsql.${op} (LEFTARG = text, RIGHTARG = int, FUNCTION = tsql.ti_${n});
CREATE FUNCTION tsql.it_${n}(a int, b text) RETURNS boolean LANGUAGE sql IMMUTABLE AS 'SELECT a OPERATOR(pg_catalog.${op}) tsql.to_int(b)';
CREATE OPERATOR tsql.${op} (LEFTARG = int, RIGHTARG = text, FUNCTION = tsql.it_${n});`).join('\n')}

/* ---- dates ---- */
CREATE FUNCTION tsql.ts(v timestamp) RETURNS timestamp LANGUAGE sql IMMUTABLE AS 'SELECT v';
CREATE FUNCTION tsql.ts(v date) RETURNS timestamp LANGUAGE sql IMMUTABLE AS 'SELECT v::timestamp';
CREATE FUNCTION tsql.ts(v time) RETURNS timestamp LANGUAGE sql IMMUTABLE AS $f$ SELECT date '1900-01-01' + v $f$;
CREATE FUNCTION tsql.ts(v timestamptz) RETURNS timestamp LANGUAGE sql STABLE AS $f$ SELECT v AT TIME ZONE 'UTC' $f$;
CREATE FUNCTION tsql.ts(v int) RETURNS timestamp LANGUAGE sql IMMUTABLE AS $f$ SELECT timestamp '1900-01-01' + v * interval '1 day' $f$;
CREATE FUNCTION tsql.ts(v text) RETURNS timestamp LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ BEGIN
  IF btrim(v) = '' THEN RETURN timestamp '1900-01-01'; END IF;
  IF pg_input_is_valid(v, 'timestamp') THEN RETURN v::timestamp; END IF;
  IF pg_input_is_valid('1900-01-01 ' || v, 'timestamp') THEN RETURN ('1900-01-01 ' || v)::timestamp; END IF;
  ${err(241, `'Conversion failed when converting date and/or time from character string.'`)} END $f$;
-- DATETIME keeps time in steps of 1/300 second.
CREATE FUNCTION tsql.tick(v timestamp) RETURNS timestamp(3) LANGUAGE sql IMMUTABLE STRICT AS $f$ SELECT (date_trunc('second', v) + pg_catalog.round(extract(microseconds FROM v)::bigint % 1000000 * 0.0003) / 0.3 * interval '1 millisecond')::timestamp(3) $f$;
CREATE FUNCTION tsql.part(p text) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $f$ BEGIN RETURN CASE
  WHEN p IN ('year','yy','yyyy') THEN 'year' WHEN p IN ('quarter','qq','q') THEN 'quarter' WHEN p IN ('month','mm','m') THEN 'month' WHEN p IN ('dayofyear','dy','y') THEN 'dayofyear'
  WHEN p IN ('day','dd','d') THEN 'day' WHEN p IN ('week','wk','ww') THEN 'week' WHEN p IN ('iso_week','isowk','isoww') THEN 'iso_week' WHEN p IN ('weekday','dw','w') THEN 'weekday'
  WHEN p IN ('hour','hh') THEN 'hour' WHEN p IN ('minute','mi','n') THEN 'minute' WHEN p IN ('second','ss','s') THEN 'second' WHEN p IN ('millisecond','ms') THEN 'millisecond'
  WHEN p IN ('microsecond','mcs') THEN 'microsecond' WHEN p IN ('nanosecond','ns') THEN 'nanosecond' ELSE p END; END $f$;
CREATE FUNCTION tsql.dateadd(p text, n bigint, d timestamp) RETURNS timestamp LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ BEGIN
  CASE tsql.part(p) WHEN 'year' THEN RETURN d + make_interval(years => n::int); WHEN 'quarter' THEN RETURN d + make_interval(months => 3 * n::int); WHEN 'month' THEN RETURN d + make_interval(months => n::int);
  WHEN 'week' THEN RETURN d + n * interval '7 days'; WHEN 'day', 'dayofyear', 'weekday' THEN RETURN d + n * interval '1 day'; WHEN 'hour' THEN RETURN d + n * interval '1 hour';
  WHEN 'minute' THEN RETURN d + n * interval '1 minute'; WHEN 'second' THEN RETURN d + n * interval '1 second'; WHEN 'millisecond' THEN RETURN d + n * interval '1 millisecond';
  WHEN 'microsecond' THEN RETURN d + n * interval '1 microsecond'; ELSE ${err(155, `pg_catalog.format('''%s'' is not a recognized dateadd option.', p)`)} END CASE; END $f$;
CREATE FUNCTION tsql.dateadd(p text, n bigint, d date) RETURNS date LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ BEGIN
  IF tsql.part(p) IN ('hour','minute','second','millisecond','microsecond','nanosecond') THEN ${err(9810, `pg_catalog.format('The datepart %s is not supported by date function dateadd for data type date.', p)`)} END IF;
  RETURN tsql.dateadd(p, n, d::timestamp)::date; END $f$;
CREATE FUNCTION tsql.dateadd(p text, n bigint, d time) RETURNS time LANGUAGE sql IMMUTABLE STRICT AS $f$ SELECT tsql.dateadd(p, n, tsql.ts(d))::time $f$;
CREATE FUNCTION tsql.dateadd(p text, n bigint, d timestamptz) RETURNS timestamptz LANGUAGE sql STABLE STRICT AS $f$ SELECT tsql.dateadd(p, n, d AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' $f$;
-- Counts the boundaries crossed between a and b, not the elapsed time.
CREATE FUNCTION tsql.datediff(p text, a timestamp, b timestamp) RETURNS bigint LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ DECLARE k text := tsql.part(p); BEGIN
  CASE k WHEN 'year' THEN RETURN extract(year FROM b) - extract(year FROM a);
  WHEN 'quarter' THEN RETURN 4 * (extract(year FROM b) - extract(year FROM a)) + extract(quarter FROM b) - extract(quarter FROM a);
  WHEN 'month' THEN RETURN 12 * (extract(year FROM b) - extract(year FROM a)) + extract(month FROM b) - extract(month FROM a);
  WHEN 'day', 'dayofyear', 'weekday' THEN RETURN b::date OPERATOR(pg_catalog.-) a::date;
  WHEN 'week' THEN RETURN floor((b::date OPERATOR(pg_catalog.-) date '1899-12-31') / 7.0) - floor((a::date OPERATOR(pg_catalog.-) date '1899-12-31') / 7.0);
  WHEN 'hour' THEN RETURN extract(epoch FROM date_trunc('hour', b) - date_trunc('hour', a)) / 3600;
  WHEN 'minute' THEN RETURN extract(epoch FROM date_trunc('minute', b) - date_trunc('minute', a)) / 60;
  WHEN 'second' THEN RETURN extract(epoch FROM date_trunc('second', b) - date_trunc('second', a));
  WHEN 'millisecond' THEN RETURN extract(epoch FROM date_trunc('milliseconds', b) - date_trunc('milliseconds', a)) * 1000;
  WHEN 'microsecond' THEN RETURN extract(epoch FROM b - a) * 1000000;
  ELSE ${err(155, `pg_catalog.format('''%s'' is not a recognized datediff option.', p)`)} END CASE; END $f$;
CREATE FUNCTION tsql.datepart(p text, d timestamp, first int DEFAULT 7) RETURNS int LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ BEGIN
  CASE tsql.part(p) WHEN 'year' THEN RETURN extract(year FROM d); WHEN 'quarter' THEN RETURN extract(quarter FROM d); WHEN 'month' THEN RETURN extract(month FROM d); WHEN 'day' THEN RETURN extract(day FROM d);
  WHEN 'dayofyear' THEN RETURN extract(doy FROM d); WHEN 'iso_week' THEN RETURN extract(week FROM d); WHEN 'weekday' THEN RETURN (extract(isodow FROM d)::int - first + 7) % 7 + 1;
  WHEN 'week' THEN RETURN tsql.datediff('week', date_trunc('year', d), d) + 1; WHEN 'hour' THEN RETURN extract(hour FROM d); WHEN 'minute' THEN RETURN extract(minute FROM d);
  WHEN 'second' THEN RETURN floor(extract(second FROM d)); WHEN 'millisecond' THEN RETURN floor(extract(milliseconds FROM d))::int % 1000; WHEN 'microsecond' THEN RETURN extract(microseconds FROM d)::int % 1000000;
  ELSE ${err(155, `pg_catalog.format('''%s'' is not a recognized datepart option.', p)`)} END CASE; END $f$;
CREATE FUNCTION tsql.datename(p text, d timestamp) RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE tsql.part(p) WHEN 'month' THEN to_char(d, 'FMMonth') WHEN 'weekday' THEN to_char(d, 'FMDay') ELSE tsql.datepart(p, d)::text END $f$;
CREATE FUNCTION tsql.datetrunc(p text, d timestamp) RETURNS timestamp LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE tsql.part(p) WHEN 'week' THEN date_trunc('day', d) - extract(dow FROM d) * interval '1 day' WHEN 'iso_week' THEN date_trunc('week', d) WHEN 'dayofyear' THEN date_trunc('day', d) ELSE date_trunc(tsql.part(p), d) END $f$;
CREATE FUNCTION tsql.datetrunc(p text, d date) RETURNS date LANGUAGE sql IMMUTABLE AS $f$ SELECT tsql.datetrunc(p, d::timestamp)::date $f$;
CREATE FUNCTION tsql.date_bucket(p text, n int, d timestamp, o timestamp DEFAULT '1900-01-01') RETURNS timestamp LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ DECLARE k text := tsql.part(p); m int; BEGIN
  IF k IN ('year','quarter','month') THEN m := n * CASE k WHEN 'year' THEN 12 WHEN 'quarter' THEN 3 ELSE 1 END; RETURN o + make_interval(months => (floor(((extract(year FROM d) - extract(year FROM o)) * 12 + extract(month FROM d) - extract(month FROM o) - CASE WHEN extract(day FROM d) < extract(day FROM o) THEN 1 ELSE 0 END) / m) * m)::int); END IF;
  RETURN date_bin(n * CASE k WHEN 'week' THEN interval '7 days' WHEN 'day' THEN interval '1 day' WHEN 'hour' THEN interval '1 hour' WHEN 'minute' THEN interval '1 minute' WHEN 'second' THEN interval '1 second' ELSE interval '1 millisecond' END, d, o); END $f$;
CREATE FUNCTION tsql.date_bucket(p text, n int, d date, o timestamp DEFAULT '1900-01-01') RETURNS date LANGUAGE sql IMMUTABLE STRICT AS $f$ SELECT tsql.date_bucket(p, n, d::timestamp, o)::date $f$;
CREATE FUNCTION tsql.eomonth(d timestamp, n int DEFAULT 0) RETURNS date LANGUAGE sql IMMUTABLE AS $f$ SELECT (date_trunc('month', d) + make_interval(months => n + 1) - interval '1 day')::date $f$;
CREATE FUNCTION tsql.mkdate(y int, m int, d int) RETURNS date LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ BEGIN RETURN make_date(y, m, d); EXCEPTION WHEN datetime_field_overflow THEN ${err(289, `'Cannot construct data type date, some of the arguments have values which are not valid.'`)} END $f$;
-- SQL Server reads empty text as 0, or as 1 January 1900, except for DECIMAL. MONEY also allows $ and thousands commas.
CREATE FUNCTION tsql.plain(v text, k text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE
  WHEN k = 'int' AND btrim(v) IN ('', '-', '+') THEN '0' WHEN k = 'float' AND btrim(v) = '' THEN '0' WHEN k = 'date' AND btrim(v) = '' THEN '1900-01-01'
  WHEN k = 'money' THEN CASE WHEN btrim(v) = '' THEN '0' ELSE pg_catalog.replace(pg_catalog.replace(v, ',', ''), '$', '') END ELSE v END $f$;
CREATE FUNCTION tsql.sign(v int) RETURNS int LANGUAGE sql IMMUTABLE AS 'SELECT pg_catalog.sign(v::numeric)::int';
CREATE FUNCTION tsql.sign(v bigint) RETURNS bigint LANGUAGE sql IMMUTABLE AS 'SELECT pg_catalog.sign(v::numeric)::bigint';
CREATE FUNCTION tsql.sign(v numeric) RETURNS numeric LANGUAGE sql IMMUTABLE AS 'SELECT pg_catalog.round(pg_catalog.sign(v), scale(v))';
CREATE FUNCTION tsql.sign(v double precision) RETURNS double precision LANGUAGE sql IMMUTABLE AS 'SELECT pg_catalog.sign(v)';
CREATE FUNCTION tsql.valid(v text, t text) RETURNS boolean LANGUAGE sql IMMUTABLE AS 'SELECT v IS NOT NULL AND pg_input_is_valid(v, t)';

/* ---- numbers ---- */
CREATE FUNCTION tsql.round(v numeric, n int, t int DEFAULT 0) RETURNS numeric LANGUAGE sql IMMUTABLE AS 'SELECT CASE WHEN t = 0 THEN pg_catalog.round(v, n) ELSE trunc(v, n) END';
CREATE FUNCTION tsql.round(v double precision, n int, t int DEFAULT 0) RETURNS double precision LANGUAGE sql IMMUTABLE AS 'SELECT (CASE WHEN t = 0 THEN pg_catalog.round(v::numeric, n) ELSE trunc(v::numeric, n) END)::double precision';
CREATE FUNCTION tsql.round(v int, n int, t int DEFAULT 0) RETURNS int LANGUAGE sql IMMUTABLE AS 'SELECT (CASE WHEN t = 0 THEN pg_catalog.round(v::numeric, n) ELSE trunc(v::numeric, n) END)::int';
CREATE FUNCTION tsql.round(v bigint, n int, t int DEFAULT 0) RETURNS bigint LANGUAGE sql IMMUTABLE AS 'SELECT (CASE WHEN t = 0 THEN pg_catalog.round(v::numeric, n) ELSE trunc(v::numeric, n) END)::bigint';
-- POWER returns the type of its first argument, so a DECIMAL base is rounded to its own scale.
CREATE FUNCTION tsql.power(b int, e double precision) RETURNS int LANGUAGE sql IMMUTABLE AS 'SELECT tsql.to_int(pg_catalog.power(b::double precision, e))';
CREATE FUNCTION tsql.power(b bigint, e double precision) RETURNS bigint LANGUAGE sql IMMUTABLE AS 'SELECT tsql.to_bigint(pg_catalog.power(b::double precision, e))';
CREATE FUNCTION tsql.power(b numeric, e double precision) RETURNS numeric LANGUAGE sql IMMUTABLE AS 'SELECT pg_catalog.round(pg_catalog.power(b::double precision, e)::numeric, scale(b))';
CREATE FUNCTION tsql.power(b double precision, e double precision) RETURNS double precision LANGUAGE sql IMMUTABLE AS 'SELECT pg_catalog.power(b, e)';
CREATE FUNCTION tsql.isnumeric(v text) RETURNS int LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE WHEN v IS NOT NULL AND (btrim(v) COLLATE "C") ~ '^[-+]?[$]?(\\d[\\d,]*\\.?\\d*|\\.\\d+)([eE][-+]?\\d+)?$' THEN 1 ELSE 0 END $f$;

/* ---- strings ---- */
CREATE FUNCTION tsql.len(v text) RETURNS int LANGUAGE sql IMMUTABLE AS $f$ SELECT char_length(rtrim(v, ' ')) $f$;
CREATE FUNCTION tsql.rx(p text, esc text DEFAULT NULL) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $f$ DECLARE o text := ''; i int := 1; c text; j int; b text; BEGIN
  WHILE i <= char_length(p) LOOP c := substr(p, i, 1);
    IF esc IS NOT NULL AND c = esc THEN i := i + 1; o := o || regexp_replace(substr(p, i, 1), '([^[:alnum:]_])', '\\\\\\1');
    ELSIF c = '%' THEN o := o || '.*'; ELSIF c = '_' THEN o := o || '.';
    ELSIF c = '[' THEN j := strpos(substr(p, i + 1), ']'); IF j = 0 THEN o := o || '\\['; ELSE b := substr(p, i + 1, j - 1); o := o || CASE WHEN b LIKE '^%' THEN '[^' || pg_catalog.replace(substr(b, 2), '\\', '\\\\') ELSE '[' || pg_catalog.replace(b, '\\', '\\\\') END || ']'; i := i + j; END IF;
    ELSE o := o || regexp_replace(c, '([^[:alnum:]_[:space:]])', '\\\\\\1'); END IF;
    i := i + 1; END LOOP; RETURN o; END $f$;
CREATE FUNCTION tsql."like"(v text, p text, esc text DEFAULT NULL) RETURNS boolean LANGUAGE sql IMMUTABLE AS $f$ SELECT (v COLLATE "C") ~* ('^(?:' || tsql.rx(p COLLATE "C", esc COLLATE "C") || ')$') $f$;
CREATE FUNCTION tsql.patindex(p text, v text) RETURNS int LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE WHEN v IS NULL OR p IS NULL THEN NULL WHEN p LIKE '\\%%' THEN regexp_instr(v COLLATE "C", tsql.rx(substr(p, 2) COLLATE "C") || CASE WHEN p LIKE '%\\%' THEN '' ELSE '$' END, 1, 1, 0, 'i') ELSE regexp_instr(v COLLATE "C", '^' || tsql.rx(p COLLATE "C"), 1, 1, 0, 'i') END $f$;
CREATE FUNCTION tsql.charindex(f text, v text, s bigint DEFAULT 1) RETURNS int LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE WHEN strpos(lower(substr(v, greatest(s, 1)::int)) COLLATE "C", lower(f) COLLATE "C") = 0 OR f = '' THEN CASE WHEN v IS NULL OR f IS NULL THEN NULL ELSE 0 END ELSE strpos(lower(substr(v, greatest(s, 1)::int)) COLLATE "C", lower(f) COLLATE "C") + greatest(s, 1)::int - 1 END $f$;
CREATE FUNCTION tsql.replace(v text, a text, b text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE WHEN a = '' THEN v ELSE regexp_replace(v COLLATE "C", regexp_replace(a COLLATE "C", '([^[:alnum:]_[:space:]])', '\\\\\\1', 'g'), pg_catalog.replace(b, '\\', '\\\\'), 'gi') END $f$;
CREATE FUNCTION tsql.stuff(v text, s int, n int, r text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE WHEN s < 1 OR s > char_length(v) OR n < 0 THEN NULL ELSE substr(v, 1, s - 1) || coalesce(r, '') || substr(v, s + n) END $f$;
CREATE FUNCTION tsql.quotename(v text, q text DEFAULT '[') RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE WHEN q IN ('[', ']') THEN '[' || pg_catalog.replace(v, ']', ']]') || ']' ELSE q || pg_catalog.replace(v, q, q || q) || q END $f$;
CREATE FUNCTION tsql.string_split(v text, sep text) RETURNS TABLE(value text, ordinal bigint) LANGUAGE sql IMMUTABLE AS $f$ SELECT x, n FROM unnest(string_to_array(v, sep)) WITH ORDINALITY u(x, n) $f$;
CREATE FUNCTION tsql.series(a bigint, b bigint, s bigint DEFAULT NULL) RETURNS TABLE(value bigint) LANGUAGE sql IMMUTABLE AS $f$ SELECT * FROM generate_series(a, b, coalesce(s, CASE WHEN a <= b THEN 1 ELSE -1 END)) $f$;
CREATE FUNCTION tsql.format(v numeric, f text) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ DECLARE n int := coalesce(nullif(substr(f, 2), '')::int, 2); d text; BEGIN
  CASE WHEN upper(left(f, 1)) = 'N' AND f ~ '^.\\d*$' THEN RETURN to_char(pg_catalog.round(v, n), 'FM999,999,999,999,999,990' || CASE WHEN n > 0 THEN '.' || repeat('0', n) ELSE '' END);
  WHEN upper(left(f, 1)) = 'P' AND f ~ '^.\\d*$' THEN RETURN to_char(pg_catalog.round(v * 100, n), 'FM999,999,999,990' || CASE WHEN n > 0 THEN '.' || repeat('0', n) ELSE '' END) || '%';
  WHEN upper(left(f, 1)) = 'C' AND f ~ '^.\\d*$' THEN RETURN CASE WHEN v < 0 THEN '-' ELSE '' END || '$' || to_char(pg_catalog.round(abs(v), n), 'FM999,999,999,999,990' || CASE WHEN n > 0 THEN '.' || repeat('0', n) ELSE '' END);
  WHEN upper(left(f, 1)) = 'F' AND f ~ '^.\\d*$' THEN RETURN to_char(pg_catalog.round(v, n), 'FM9999999999999999990' || CASE WHEN n > 0 THEN '.' || repeat('0', n) ELSE '' END);
  WHEN upper(left(f, 1)) = 'D' AND f ~ '^.\\d+$' THEN RETURN lpad(v::bigint::text, n, '0');
  ELSE RETURN to_char(v, 'FM' || translate(regexp_replace(f, '#', '9', 'g'), '', '')); END CASE; EXCEPTION WHEN invalid_text_representation THEN RETURN to_char(v, 'FM' || pg_catalog.replace(f, '#', '9')); END $f$;
CREATE FUNCTION tsql.format(v timestamp, f text) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ BEGIN f := pg_catalog.replace(f, 'yyyy', 'YYYY'); f := pg_catalog.replace(f, 'yy', 'YY'); f := pg_catalog.replace(f, 'MMMM', 'FMMonth'); f := pg_catalog.replace(f, 'MMM', 'Mon'); f := pg_catalog.replace(f, 'dddd', 'FMDay'); f := pg_catalog.replace(f, 'ddd', 'Dy'); f := pg_catalog.replace(f, 'dd', 'DD'); f := pg_catalog.replace(f, 'HH', 'HH24'); f := pg_catalog.replace(f, 'hh', 'HH12'); f := pg_catalog.replace(f, 'mm', 'MI'); f := pg_catalog.replace(f, 'ss', 'SS'); f := pg_catalog.replace(f, 'fff', 'MS'); f := pg_catalog.replace(f, 'tt', 'AM'); RETURN to_char(v, f); END $f$;
CREATE FUNCTION tsql.jmin(j json) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT AS $f$ BEGIN RETURN CASE json_typeof(j) WHEN 'object' THEN '{' || coalesce((SELECT string_agg(to_json(k)::text || ':' || tsql.jmin(v), ',') FROM json_each(j) e(k, v)), '') || '}' WHEN 'array' THEN '[' || coalesce((SELECT string_agg(tsql.jmin(v), ',' ORDER BY o) FROM json_array_elements(j) WITH ORDINALITY a(v, o)), '') || ']' ELSE j::text END; END $f$;
CREATE FUNCTION tsql.json_value(j text, p text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT jsonb_path_query_first(j::jsonb, p::jsonpath) #>> '{}' $f$;
CREATE FUNCTION tsql.json_query(j text, p text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT tsql.jmin(jsonb_path_query_first(j::jsonb, p::jsonpath)::json) $f$;

/* ---- aggregates: SUM and AVG keep the integer type ---- */
CREATE FUNCTION tsql.avg_int(a bigint[]) RETURNS int LANGUAGE sql IMMUTABLE AS 'SELECT CASE WHEN a[1] = 0 THEN NULL ELSE (a[2] / a[1])::int END';
CREATE AGGREGATE tsql.avg(int) (SFUNC = int4_avg_accum, STYPE = bigint[], FINALFUNC = tsql.avg_int, INITCOND = '{0,0}');
CREATE AGGREGATE tsql.avg(smallint) (SFUNC = int2_avg_accum, STYPE = bigint[], FINALFUNC = tsql.avg_int, INITCOND = '{0,0}');
CREATE FUNCTION tsql.acc_big(a numeric[], v bigint) RETURNS numeric[] LANGUAGE sql IMMUTABLE STRICT AS 'SELECT ARRAY[a[1] + 1, a[2] + v]';
CREATE FUNCTION tsql.avg_big(a numeric[]) RETURNS bigint LANGUAGE sql IMMUTABLE AS 'SELECT CASE WHEN a[1] = 0 THEN NULL ELSE trunc(a[2] / a[1])::bigint END';
CREATE AGGREGATE tsql.avg(bigint) (SFUNC = tsql.acc_big, STYPE = numeric[], FINALFUNC = tsql.avg_big, INITCOND = '{0,0}');
CREATE FUNCTION tsql.sum_big(a numeric[]) RETURNS bigint LANGUAGE sql IMMUTABLE AS 'SELECT CASE WHEN a[1] = 0 THEN NULL ELSE a[2]::bigint END';
CREATE AGGREGATE tsql.sum(bigint) (SFUNC = tsql.acc_big, STYPE = numeric[], FINALFUNC = tsql.sum_big, INITCOND = '{0,0}');
CREATE FUNCTION tsql.sum_int(a bigint[]) RETURNS int LANGUAGE plpgsql IMMUTABLE AS $f$ BEGIN IF a[1] = 0 THEN RETURN NULL; END IF; IF a[2] NOT BETWEEN -2147483648 AND 2147483647 THEN ${err(8115, `'Arithmetic overflow error converting expression to data type int.'`)} END IF; RETURN a[2]::int; END $f$;
CREATE AGGREGATE tsql.sum(int) (SFUNC = int4_avg_accum, STYPE = bigint[], FINALFUNC = tsql.sum_int, INITCOND = '{0,0}');
CREATE AGGREGATE tsql.sum(smallint) (SFUNC = int2_avg_accum, STYPE = bigint[], FINALFUNC = tsql.sum_int, INITCOND = '{0,0}');
CREATE FUNCTION tsql.pct_acc(a double precision[], p double precision, v double precision) RETURNS double precision[] LANGUAGE sql IMMUTABLE AS 'SELECT CASE WHEN v IS NULL THEN CASE WHEN a IS NULL THEN ARRAY[p] ELSE a END ELSE coalesce(a, ARRAY[p]) || v END';
CREATE FUNCTION tsql.pct_cont_fin(a double precision[]) RETURNS double precision LANGUAGE sql IMMUTABLE AS 'SELECT percentile_cont(a[1]) WITHIN GROUP (ORDER BY x) FROM unnest(a[2:]) x';
CREATE FUNCTION tsql.pct_disc_fin(a double precision[]) RETURNS double precision LANGUAGE sql IMMUTABLE AS 'SELECT percentile_disc(a[1]) WITHIN GROUP (ORDER BY x) FROM unnest(a[2:]) x';
CREATE AGGREGATE tsql.pct_cont(double precision, double precision) (SFUNC = tsql.pct_acc, STYPE = double precision[], FINALFUNC = tsql.pct_cont_fin);
CREATE AGGREGATE tsql.pct_disc(double precision, double precision) (SFUNC = tsql.pct_acc, STYPE = double precision[], FINALFUNC = tsql.pct_disc_fin);

/* ---- the catalog views people use most. A primary key is stored as the only unique index with distinct NULLs ---- */
CREATE VIEW tsql.sys_tables AS SELECT c.relname::text COLLATE tsql.ci AS name, c.oid::int AS object_id, c.relnamespace::int AS schema_id, 'USER_TABLE' AS type_desc FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND n.nspname NOT LIKE 'pg\\_%' AND n.nspname NOT IN ('information_schema', 'tsql');
CREATE FUNCTION tsql.object_id(v text, t text) RETURNS int LANGUAGE sql STABLE AS $f$
  WITH p AS (SELECT array_agg(lower(coalesce(pg_catalog.replace(m[1], ']]', ']'), m[2])) ORDER BY n) AS a FROM regexp_matches(v COLLATE "C", '\\[((?:[^]]|\\]\\])+)\\]|([^.\\[\\]]+)', 'g') WITH ORDINALITY AS r(m, n))
  SELECT c.oid::int FROM p JOIN pg_class c ON c.relname::text = p.a[array_length(p.a, 1)] JOIN pg_namespace s ON s.oid = c.relnamespace AND s.nspname::text = CASE WHEN array_length(p.a, 1) > 1 THEN p.a[array_length(p.a, 1) - 1] ELSE 'dbo' END
  WHERE (c.relkind = 'r' AND coalesce(t, 'U') = 'U') OR (c.relkind = 'v' AND coalesce(t, 'V') = 'V') LIMIT 1 $f$;
CREATE VIEW tsql.sys_columns AS SELECT a.attrelid::int AS object_id, a.attname::text COLLATE tsql.ci AS name, a.attnum::int AS column_id, (NOT a.attnotnull)::int::smallint AS is_nullable, (a.attidentity <> '')::int::smallint AS is_identity FROM pg_attribute a JOIN tsql.sys_tables t ON t.object_id = a.attrelid::int WHERE a.attnum > 0 AND NOT a.attisdropped;
CREATE VIEW tsql.sys_indexes AS
  WITH i AS (SELECT x.indrelid::int AS object_id, x.indexrelid, c.relname::text AS name, x.indisunique, x.indisunique AND NOT x.indnullsnotdistinct AS indisprimary, pg_get_expr(x.indpred, x.indrelid) AS pred,
      (obj_description(x.indexrelid, 'pg_class') = 'clustered') IS TRUE OR (x.indisunique AND NOT x.indnullsnotdistinct AND obj_description(x.indrelid, 'pg_class') IS DISTINCT FROM 'heap') AS cl
    FROM pg_index x JOIN pg_class c ON c.oid = x.indexrelid JOIN tsql.sys_tables t ON t.object_id = x.indrelid::int)
  SELECT object_id, name COLLATE tsql.ci AS name, (CASE WHEN cl THEN 1 ELSE 1 + row_number() OVER (PARTITION BY object_id, cl ORDER BY indexrelid) END)::int AS index_id, (CASE WHEN cl THEN 1 ELSE 2 END)::smallint AS type,
    CASE WHEN cl THEN 'CLUSTERED' ELSE 'NONCLUSTERED' END AS type_desc, indisunique::int::smallint AS is_unique, indisprimary::int::smallint AS is_primary_key, (pred IS NOT NULL)::int::smallint AS has_filter, pred AS filter_definition, indexrelid::int AS pg_index FROM i
  UNION ALL SELECT t.object_id, NULL, 0, 0::smallint, 'HEAP', 0::smallint, 0::smallint, 0::smallint, NULL, 0 FROM tsql.sys_tables t WHERE NOT EXISTS (SELECT 1 FROM i WHERE i.object_id = t.object_id AND i.cl);
CREATE VIEW tsql.sys_index_columns AS SELECT i.object_id, i.index_id, k.n::int AS index_column_id, k.att::int AS column_id, (CASE WHEN k.n <= x.indnkeyatts THEN k.n ELSE 0 END)::smallint AS key_ordinal,
    (CASE WHEN k.n <= x.indnkeyatts THEN x.indoption[k.n - 1] & 1 ELSE 0 END)::smallint AS is_descending_key, (k.n > x.indnkeyatts)::int::smallint AS is_included_column
  FROM tsql.sys_indexes i JOIN pg_index x ON x.indexrelid::int = i.pg_index CROSS JOIN LATERAL unnest(x.indkey::int2[]) WITH ORDINALITY AS k(att, n);

/* ---- recursion limit: tick once per level, check when a row appears ---- */
CREATE FUNCTION tsql.rec_start(id text) RETURNS boolean LANGUAGE plpgsql VOLATILE AS $f$ BEGIN PERFORM set_config('tsql.r' || id, '0', false); RETURN true; END $f$;
CREATE FUNCTION tsql.rec_tick(id text) RETURNS boolean LANGUAGE plpgsql STABLE AS $f$ BEGIN PERFORM set_config('tsql.r' || id, (coalesce(nullif(current_setting('tsql.r' || id, true), ''), '0')::int + 1)::text, false); RETURN true; END $f$;
CREATE FUNCTION tsql.rec_ok(id text, lim int) RETURNS boolean LANGUAGE plpgsql VOLATILE AS $f$ BEGIN IF lim > 0 AND current_setting('tsql.r' || id, true)::int > lim THEN ${err(530, `pg_catalog.format('The statement terminated. The maximum recursion %s has been exhausted before statement completion.', lim)`)} END IF; RETURN true; END $f$;
`;
