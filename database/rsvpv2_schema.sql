--
-- PostgreSQL database dump
--

\restrict 8S6vjnDBcWpfuDRv1SktP08g5RLg50rVwCTeeIxxw0KSygyn9UOvnxMfgvvoFkh

-- Dumped from database version 18.4
-- Dumped by pg_dump version 18.4

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pg_trgm; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;


--
-- Name: EXTENSION pg_trgm; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pg_trgm IS 'text similarity measurement and index searching based on trigrams';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: app_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_settings (
    singleton boolean DEFAULT true NOT NULL,
    site_name text DEFAULT 'Prestige One'::text NOT NULL,
    header_label text DEFAULT 'EVENT REGISTRATION'::text NOT NULL,
    footer_text text DEFAULT 'Prestige One'::text NOT NULL,
    default_hero_image_url text DEFAULT '/images/sanct-foot.webp'::text NOT NULL,
    logo_dark_url text DEFAULT '/images/prestigeone_logo_oneline_dark-hr.svg'::text NOT NULL,
    logo_light_url text DEFAULT '/images/prestigeone_logo_oneline_white.svg'::text NOT NULL,
    email_from_name text DEFAULT 'Prestige One Events'::text NOT NULL,
    email_from_address text DEFAULT ''::text NOT NULL,
    google_tag_manager_id text DEFAULT ''::text NOT NULL,
    google_analytics_id text DEFAULT ''::text NOT NULL,
    meta_pixel_id text DEFAULT ''::text NOT NULL,
    spam_min_seconds integer DEFAULT 3 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    CONSTRAINT app_settings_singleton_check CHECK (singleton),
    CONSTRAINT app_settings_spam_min_seconds_check CHECK (((spam_min_seconds >= 1) AND (spam_min_seconds <= 30)))
);


--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    user_id uuid,
    event_id uuid,
    action text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.audit_log_id_seq OWNED BY public.audit_log.id;


--
-- Name: check_in_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.check_in_log (
    id bigint NOT NULL,
    registration_id uuid NOT NULL,
    event_id uuid NOT NULL,
    user_id uuid,
    attendee_count integer NOT NULL,
    action text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT check_in_log_action_check CHECK ((action = ANY (ARRAY['check_in'::text, 'undo'::text]))),
    CONSTRAINT check_in_log_attendee_count_check CHECK ((attendee_count >= 0))
);


--
-- Name: check_in_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.check_in_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: check_in_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.check_in_log_id_seq OWNED BY public.check_in_log.id;


--
-- Name: companies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.companies (
    id uuid NOT NULL,
    name text NOT NULL,
    normalized_name text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT companies_status_check CHECK ((status = ANY (ARRAY['approved'::text, 'pending'::text, 'archived'::text])))
);


--
-- Name: email_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_log (
    id bigint NOT NULL,
    registration_id uuid NOT NULL,
    kind text NOT NULL,
    recipient text NOT NULL,
    status text NOT NULL,
    error_message text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT email_log_status_check CHECK ((status = ANY (ARRAY['sent'::text, 'failed'::text, 'skipped'::text])))
);


--
-- Name: email_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.email_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: email_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.email_log_id_seq OWNED BY public.email_log.id;


--
-- Name: event_access; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_access (
    event_id uuid NOT NULL,
    user_id uuid NOT NULL
);


--
-- Name: events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.events (
    id uuid NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    venue text DEFAULT ''::text NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone,
    timezone text DEFAULT 'Asia/Dubai'::text NOT NULL,
    opens_at timestamp with time zone,
    closes_at timestamp with time zone,
    status text DEFAULT 'draft'::text NOT NULL,
    capacity integer,
    max_guests integer DEFAULT 5 NOT NULL,
    waitlist_enabled boolean DEFAULT false NOT NULL,
    required_fields jsonb DEFAULT '["name", "email", "phone", "company"]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    qr_enabled boolean DEFAULT false NOT NULL,
    confirmation_email_enabled boolean DEFAULT true NOT NULL,
    hero_image_url text DEFAULT '/images/sanct-foot.webp'::text NOT NULL,
    page_content jsonb DEFAULT '{}'::jsonb NOT NULL,
    form_schema jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT events_capacity_check CHECK ((capacity > 0)),
    CONSTRAINT events_hero_image_required_check CHECK ((btrim(hero_image_url) <> ''::text)),
    CONSTRAINT events_max_guests_check CHECK (((max_guests >= 1) AND (max_guests <= 50))),
    CONSTRAINT events_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'closed'::text, 'archived'::text])))
);


--
-- Name: rate_limits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rate_limits (
    key text NOT NULL,
    hits integer DEFAULT 1 NOT NULL,
    expires_at timestamp with time zone NOT NULL
);


--
-- Name: registrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.registrations (
    id uuid NOT NULL,
    reference text NOT NULL,
    event_id uuid NOT NULL,
    company_id uuid,
    company_name text DEFAULT ''::text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    phone text DEFAULT ''::text NOT NULL,
    attendee_type text NOT NULL,
    sales_id uuid,
    bdm_id uuid,
    guest_count integer NOT NULL,
    message text DEFAULT ''::text NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    status text NOT NULL,
    idempotency_key uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    phone_country_iso text DEFAULT ''::text NOT NULL,
    phone_country_code text DEFAULT ''::text NOT NULL,
    custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL,
    ticket_token_hash text,
    manage_token_hash text,
    checked_in_at timestamp with time zone,
    checked_in_by uuid,
    checked_in_count integer DEFAULT 0 NOT NULL,
    email_status text DEFAULT 'pending'::text NOT NULL,
    email_sent_at timestamp with time zone,
    CONSTRAINT registrations_attendee_type_check CHECK ((attendee_type = ANY (ARRAY['Broker'::text, 'Individual'::text, 'Client'::text]))),
    CONSTRAINT registrations_checked_in_count_check CHECK (((checked_in_count >= 0) AND (checked_in_count <= guest_count))),
    CONSTRAINT registrations_guest_count_check CHECK (((guest_count >= 1) AND (guest_count <= 50))),
    CONSTRAINT registrations_phone_country_iso_check CHECK (((phone_country_iso = ''::text) OR (phone_country_iso ~ '^[A-Z]{2}$'::text))),
    CONSTRAINT registrations_status_check CHECK ((status = ANY (ARRAY['confirmed'::text, 'waitlisted'::text, 'cancelled'::text, 'attended'::text])))
);


--
-- Name: report_page_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_page_events (
    report_page_id uuid NOT NULL,
    event_id uuid NOT NULL
);


--
-- Name: report_pages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_pages (
    id uuid NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    password_hash text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT report_pages_slug_check CHECK ((slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'::text))
);


--
-- Name: report_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_sessions (
    token_hash text NOT NULL,
    report_page_id uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    version text NOT NULL,
    applied_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    token_hash text NOT NULL,
    user_id uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL
);


--
-- Name: staff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.staff (
    id uuid NOT NULL,
    name text NOT NULL,
    kind text NOT NULL,
    team text DEFAULT ''::text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    is_team_lead boolean DEFAULT false NOT NULL,
    CONSTRAINT staff_kind_check CHECK ((kind = ANY (ARRAY['sales'::text, 'bdm'::text])))
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid NOT NULL,
    email text NOT NULL,
    name text NOT NULL,
    password_hash text NOT NULL,
    role text DEFAULT 'admin'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT users_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'manager'::text, 'viewer'::text])))
);


--
-- Name: audit_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log ALTER COLUMN id SET DEFAULT nextval('public.audit_log_id_seq'::regclass);


--
-- Name: check_in_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.check_in_log ALTER COLUMN id SET DEFAULT nextval('public.check_in_log_id_seq'::regclass);


--
-- Name: email_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_log ALTER COLUMN id SET DEFAULT nextval('public.email_log_id_seq'::regclass);


--
-- Name: app_settings app_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_settings
    ADD CONSTRAINT app_settings_pkey PRIMARY KEY (singleton);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);


--
-- Name: check_in_log check_in_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.check_in_log
    ADD CONSTRAINT check_in_log_pkey PRIMARY KEY (id);


--
-- Name: companies companies_normalized_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_normalized_name_key UNIQUE (normalized_name);


--
-- Name: companies companies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_pkey PRIMARY KEY (id);


--
-- Name: email_log email_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_log
    ADD CONSTRAINT email_log_pkey PRIMARY KEY (id);


--
-- Name: event_access event_access_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_access
    ADD CONSTRAINT event_access_pkey PRIMARY KEY (event_id, user_id);


--
-- Name: events events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);


--
-- Name: events events_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_slug_key UNIQUE (slug);


--
-- Name: rate_limits rate_limits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rate_limits
    ADD CONSTRAINT rate_limits_pkey PRIMARY KEY (key);


--
-- Name: registrations registrations_event_id_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_event_id_idempotency_key_key UNIQUE (event_id, idempotency_key);


--
-- Name: registrations registrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_pkey PRIMARY KEY (id);


--
-- Name: registrations registrations_reference_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_reference_key UNIQUE (reference);


--
-- Name: report_page_events report_page_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_page_events
    ADD CONSTRAINT report_page_events_pkey PRIMARY KEY (report_page_id, event_id);


--
-- Name: report_pages report_pages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_pages
    ADD CONSTRAINT report_pages_pkey PRIMARY KEY (id);


--
-- Name: report_pages report_pages_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_pages
    ADD CONSTRAINT report_pages_slug_key UNIQUE (slug);


--
-- Name: report_sessions report_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_sessions
    ADD CONSTRAINT report_sessions_pkey PRIMARY KEY (token_hash);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (token_hash);


--
-- Name: staff staff_name_kind_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff
    ADD CONSTRAINT staff_name_kind_key UNIQUE (name, kind);


--
-- Name: staff staff_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff
    ADD CONSTRAINT staff_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: check_in_log_event_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX check_in_log_event_date_idx ON public.check_in_log USING btree (event_id, created_at DESC);


--
-- Name: check_in_log_registration_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX check_in_log_registration_idx ON public.check_in_log USING btree (registration_id, created_at DESC);


--
-- Name: companies_filter_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX companies_filter_idx ON public.companies USING btree (status, name, id);


--
-- Name: companies_name_prefix_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX companies_name_prefix_idx ON public.companies USING btree (normalized_name text_pattern_ops) WHERE (status = 'approved'::text);


--
-- Name: companies_name_trigram_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX companies_name_trigram_idx ON public.companies USING gin (normalized_name public.gin_trgm_ops) WHERE (status = 'approved'::text);


--
-- Name: email_log_registration_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX email_log_registration_idx ON public.email_log USING btree (registration_id, created_at DESC);


--
-- Name: rate_limit_expiry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX rate_limit_expiry_idx ON public.rate_limits USING btree (expires_at);


--
-- Name: registration_active_email_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX registration_active_email_idx ON public.registrations USING btree (event_id, lower(email)) WHERE (status <> 'cancelled'::text);


--
-- Name: registration_company_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registration_company_idx ON public.registrations USING btree (company_id);


--
-- Name: registration_event_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registration_event_date_idx ON public.registrations USING btree (event_id, created_at DESC, id DESC);


--
-- Name: registration_event_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registration_event_status_idx ON public.registrations USING btree (event_id, status);


--
-- Name: registrations_lower_company_trgm_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registrations_lower_company_trgm_idx ON public.registrations USING gin (lower(company_name) public.gin_trgm_ops);


--
-- Name: registrations_lower_email_trgm_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registrations_lower_email_trgm_idx ON public.registrations USING gin (lower(email) public.gin_trgm_ops);


--
-- Name: registrations_lower_name_trgm_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registrations_lower_name_trgm_idx ON public.registrations USING gin (lower(name) public.gin_trgm_ops);


--
-- Name: registrations_lower_reference_trgm_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registrations_lower_reference_trgm_idx ON public.registrations USING gin (lower(reference) public.gin_trgm_ops);


--
-- Name: registrations_manage_token_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX registrations_manage_token_idx ON public.registrations USING btree (manage_token_hash) WHERE (manage_token_hash IS NOT NULL);


--
-- Name: registrations_phone_country_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registrations_phone_country_idx ON public.registrations USING btree (phone_country_iso, phone_country_code);


--
-- Name: registrations_status_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX registrations_status_date_idx ON public.registrations USING btree (event_id, status, created_at DESC, id DESC);


--
-- Name: registrations_ticket_token_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX registrations_ticket_token_idx ON public.registrations USING btree (ticket_token_hash) WHERE (ticket_token_hash IS NOT NULL);


--
-- Name: report_page_events_event_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX report_page_events_event_idx ON public.report_page_events USING btree (event_id, report_page_id);


--
-- Name: report_sessions_expiry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX report_sessions_expiry_idx ON public.report_sessions USING btree (expires_at);


--
-- Name: sessions_expiry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessions_expiry_idx ON public.sessions USING btree (expires_at);


--
-- Name: staff_filter_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX staff_filter_idx ON public.staff USING btree (kind, active, team, name);


--
-- Name: app_settings app_settings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_settings
    ADD CONSTRAINT app_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: audit_log audit_log_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id);


--
-- Name: audit_log audit_log_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: check_in_log check_in_log_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.check_in_log
    ADD CONSTRAINT check_in_log_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: check_in_log check_in_log_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.check_in_log
    ADD CONSTRAINT check_in_log_registration_id_fkey FOREIGN KEY (registration_id) REFERENCES public.registrations(id) ON DELETE CASCADE;


--
-- Name: check_in_log check_in_log_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.check_in_log
    ADD CONSTRAINT check_in_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: email_log email_log_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_log
    ADD CONSTRAINT email_log_registration_id_fkey FOREIGN KEY (registration_id) REFERENCES public.registrations(id) ON DELETE CASCADE;


--
-- Name: event_access event_access_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_access
    ADD CONSTRAINT event_access_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: event_access event_access_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_access
    ADD CONSTRAINT event_access_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: registrations registrations_bdm_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_bdm_id_fkey FOREIGN KEY (bdm_id) REFERENCES public.staff(id);


--
-- Name: registrations registrations_checked_in_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_checked_in_by_fkey FOREIGN KEY (checked_in_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: registrations registrations_company_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id);


--
-- Name: registrations registrations_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id);


--
-- Name: registrations registrations_sales_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_sales_id_fkey FOREIGN KEY (sales_id) REFERENCES public.staff(id);


--
-- Name: report_page_events report_page_events_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_page_events
    ADD CONSTRAINT report_page_events_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: report_page_events report_page_events_report_page_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_page_events
    ADD CONSTRAINT report_page_events_report_page_id_fkey FOREIGN KEY (report_page_id) REFERENCES public.report_pages(id) ON DELETE CASCADE;


--
-- Name: report_pages report_pages_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_pages
    ADD CONSTRAINT report_pages_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: report_sessions report_sessions_report_page_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_sessions
    ADD CONSTRAINT report_sessions_report_page_id_fkey FOREIGN KEY (report_page_id) REFERENCES public.report_pages(id) ON DELETE CASCADE;


--
-- Name: sessions sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict 8S6vjnDBcWpfuDRv1SktP08g5RLg50rVwCTeeIxxw0KSygyn9UOvnxMfgvvoFkh
