CREATE TABLE
  public.school_v2 (
    udise_code character varying(255) NOT NULL,
    grade integer NOT NULL,
    school_name character varying(255) NULL,
    cluster_id character varying(255) NULL,
    cluster_name character varying(255) NULL,
    block_id character varying(255) NULL,
    block_name character varying(255) NULL,
    district_id character varying(255) NULL,
    district_name character varying(255) NULL,
    state_id character(2) NOT NULL,
    state_name character varying(255) NULL,
    latitude double precision NULL,
    longitude double precision NULL,
    school_management character varying(255) NULL,
    school_type character varying(255) NULL,
    is_active boolean NULL,
    total_students json NULL,
    total_teachers json NULL,
    enrollment_updated_at timestamp with time zone NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
  );

ALTER TABLE
  public.school_v2
ADD
  CONSTRAINT school_v2_pkey PRIMARY KEY (udise_code, grade)