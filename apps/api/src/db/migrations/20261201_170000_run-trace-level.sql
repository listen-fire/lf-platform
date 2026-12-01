ALTER TABLE automations.trigger_run
    ADD COLUMN trace_level text CONSTRAINT trigger_run_trace_level_check CHECK (trace_level IN ('values', 'places', 'none')),
    ADD COLUMN recording_reason text CONSTRAINT trigger_run_recording_reason_check CHECK (recording_reason IN ('team_setting', 'author_test'));
