-- ONLYUS Production Media, Reactions, Replies & Shared Memories Sync

-- 1. Storage security & broader device MIME compatibility on private-media
DROP POLICY IF EXISTS "Allow public insert on private-media" ON storage.objects;

UPDATE storage.buckets
SET
  public = false,
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/heic',
    'image/heif',
    'image/avif',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'audio/webm',
    'audio/mp4',
    'audio/ogg',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/aac',
    'audio/x-m4a'
  ]
WHERE id = 'private-media';

-- 2. Allow partner-safe interaction updates (save in chat, snap viewed, whisper reveal, poll vote)
CREATE OR REPLACE FUNCTION public.update_message_interaction(
  p_message_id uuid,
  p_action text,
  p_data jsonb DEFAULT '{}'::jsonb
)
RETURNS public.messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_msg public.messages%ROWTYPE;
  v_payload jsonb;
  v_option_id text;
  v_options jsonb;
  v_new_options jsonb := '[]'::jsonb;
  v_opt jsonb;
  v_votes jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_msg
  FROM public.messages
  WHERE id = p_message_id;

  IF v_msg.id IS NULL OR NOT public.is_member(v_msg.conversation_id) THEN
    RAISE EXCEPTION 'Not authorized for this message';
  END IF;

  v_payload := COALESCE(v_msg.payload, '{}'::jsonb);

  IF p_action = 'toggle_save' THEN
    v_payload := jsonb_set(
      v_payload,
      '{saved_in_chat}',
      to_jsonb(NOT COALESCE((v_payload->>'saved_in_chat')::boolean, false)),
      true
    );
  ELSIF p_action = 'mark_snap_viewed' THEN
    v_payload := jsonb_set(v_payload, '{snap_viewed}', 'true'::jsonb, true);
  ELSIF p_action = 'reveal_whisper' THEN
    v_payload := jsonb_set(v_payload, '{revealed}', 'true'::jsonb, true);
  ELSIF p_action = 'vote_poll' THEN
    v_option_id := COALESCE(p_data->>'option_id', '');
    IF v_option_id <> '' AND jsonb_typeof(v_payload->'poll'->'options') = 'array' THEN
      v_options := v_payload->'poll'->'options';
      FOR v_opt IN SELECT * FROM jsonb_array_elements(v_options)
      LOOP
        SELECT COALESCE(jsonb_agg(val), '[]'::jsonb)
        INTO v_votes
        FROM jsonb_array_elements_text(COALESCE(v_opt->'votes', '[]'::jsonb)) AS t(val)
        WHERE val <> v_uid::text;

        IF (v_opt->>'id') = v_option_id THEN
          v_votes := v_votes || to_jsonb(v_uid::text);
        END IF;

        v_new_options := v_new_options || jsonb_build_array(
          jsonb_set(v_opt, '{votes}', v_votes, true)
        );
      END LOOP;
      v_payload := jsonb_set(v_payload, '{poll,options}', v_new_options, true);
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported message interaction: %', p_action;
  END IF;

  PERFORM pg_catalog.set_config('app.rpc_message_update', 'true', true);
  BEGIN
    UPDATE public.messages
    SET
      payload = v_payload,
      read_at = CASE
        WHEN p_action = 'mark_snap_viewed' AND v_msg.sender_id <> v_uid
          THEN COALESCE(read_at, pg_catalog.now())
        ELSE read_at
      END
    WHERE id = p_message_id
    RETURNING * INTO v_msg;
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_catalog.set_config('app.rpc_message_update', 'false', true);
    RAISE;
  END;
  PERFORM pg_catalog.set_config('app.rpc_message_update', 'false', true);

  RETURN v_msg;
END;
$$;

REVOKE ALL ON FUNCTION public.update_message_interaction(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_message_interaction(uuid, text, jsonb) TO authenticated;

-- 3. Extend shared_memories with direct storage path / image url for cross-device Gallery sync
ALTER TABLE public.shared_memories
  ADD COLUMN IF NOT EXISTS image_path text,
  ADD COLUMN IF NOT EXISTS image_url text;

-- 4. Ensure shared_memories & messages & message_reactions are in supabase_realtime + full replica for reactions DELETE
ALTER TABLE public.message_reactions REPLICA IDENTITY FULL;

DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['shared_memories', 'message_reactions', 'messages']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = v_table
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    END IF;
  END LOOP;
END $$;
