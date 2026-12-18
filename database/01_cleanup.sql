begin;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'push-tick') then
    perform cron.unschedule('push-tick');
  end if;
end $$;

drop trigger if exists trg_push_attendance on public.attendance;
drop trigger if exists trg_push_edit_notice on public.attendance_edit_notices;
drop trigger if exists trg_push_edit_request on public.attendance_edit_requests;
drop trigger if exists trg_push_edit_request_done on public.attendance_edit_requests;
drop trigger if exists trg_push_entry on public.daily_report_entries;
drop trigger if exists trg_push_exec_query on public.exec_queries;
drop trigger if exists trg_push_exec_message on public.exec_query_messages;
drop trigger if exists trg_push_incident on public.incidents;
drop trigger if exists trg_push_monthly on public.monthly_reports;

alter table public.daily_report_entries drop constraint if exists fk_dre_followup;
alter table public.daily_report_entries drop constraint if exists fk_dre_permit;
alter table public.daily_report_entries drop column if exists followup_id;
alter table public.daily_report_entries drop column if exists permit_id;

drop view if exists public.v_monthly_attendance;

drop table if exists
  public.push_categories, public.push_config, public.push_events, public.push_prefs, public.push_subscriptions,
  public.notification_inbox, public.notifications, public.ref_notification_templates,
  public.user_email_credentials, public.email_rules, public.email_rule_site_cc, public.email_send_log,
  public.site_email_defaults, public.site_email_recipients,
  public.site_incident_email_defaults, public.site_incident_email_recipients, public.site_training_email_recipients,
  public.help_articles, public.help_questions,
  public.kpi_frameworks, public.kpi_items, public.kpi_monthly_scores, public.kpi_penalties,
  public.kpi_performance_bands, public.kpi_score_items, public.kpi_violation_logs, public.ref_violation_categories,
  public.site_surveys, public.site_survey_settings, public.site_survey_access,
  public.impersonation_log,
  public.permits, public.permit_approvals, public.permit_config_approval_chain, public.permit_config_fields,
  public.permit_site_configs, public.permit_suggestions, public.ref_permit_types,
  public.patrol_plans, public.patrol_plan_versions, public.patrol_records, public.patrol_round_points,
  public.patrol_rounds, public.patrol_scans, public.ref_patrol_categories,
  public.followups, public.ref_followup_categories,
  public.leave_requests, public.leave_approvals, public.ref_leave_types,
  public.mission_requests, public.mission_approvals,
  public.minutes_of_meeting, public.mom_action_points, public.mom_discussion_points,
  public.timesheet_days, public.timesheet_metrics, public.timesheet_periods;

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (p.proname ~ '^(push_|r_|inbox_|survey_|developer_)' or p.proname = 'site_surveys_stamp')
  loop
    execute 'drop function if exists ' || r.sig;
  end loop;
end $$;

drop schema if exists ops_bench cascade;

commit;
