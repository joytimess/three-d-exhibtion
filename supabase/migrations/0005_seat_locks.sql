-- plan-03 Task 2: atomic seat locks with a 15 s lease, heartbeat, and release RPCs.
-- Spec: docs/plans/plan-03-multiplayer-avatars-and-seats.md (Task 2) · PRD FR-04.
--
-- The table is never read or written directly by clients. All access goes
-- through the three SECURITY DEFINER functions below.
--
-- Security note (accepted, recorded): player_id is chosen by the client (the
-- existing anonymous identity), so a hostile client can forge a release for a
-- player_id it knows. The blast radius is one seat in one room.

BEGIN;

CREATE TABLE IF NOT EXISTS public.seat_locks (
  room_id      text        NOT NULL,
  seat_id      text        NOT NULL,
  player_id    text        NOT NULL,
  locked_at    timestamptz NOT NULL DEFAULT now(),
  heartbeat_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, seat_id),
  CONSTRAINT seat_locks_room_id_format
    CHECK (room_id ~ '^exhibition-room-[1-9][0-9]*$'),
  CONSTRAINT seat_locks_seat_id_contract
    CHECK (seat_id IN (
      'Seat_Lounge_01', 'Seat_Lounge_02', 'Seat_Lounge_03', 'Seat_Lounge_04',
      'Seat_Courtyard_01', 'Seat_Courtyard_02', 'Seat_Courtyard_03',
      'Seat_Courtyard_04', 'Seat_Courtyard_05', 'Seat_Courtyard_06'
    )),
  CONSTRAINT seat_locks_player_id_length
    CHECK (char_length(player_id) BETWEEN 1 AND 64)
);

CREATE INDEX IF NOT EXISTS seat_locks_room_player_idx
  ON public.seat_locks (room_id, player_id);

ALTER TABLE public.seat_locks ENABLE ROW LEVEL SECURITY;
-- No policy is created on purpose: with RLS on and no policy, anon and
-- authenticated get no rows. The REVOKE makes the intent explicit.
REVOKE ALL ON public.seat_locks FROM anon, authenticated;

-- Grant a seat. Exactly one player can hold a seat in a room.
--   * A stale lease (no heartbeat for 15 s) is reclaimed first.
--   * A player holds at most one seat per room, so their other seat is released.
--   * INSERT ... ON CONFLICT serialises concurrent requests on the same primary
--     key. The second transaction waits, sees the conflict, the WHERE fails,
--     RETURNING yields no row, and the request is DENIED.
CREATE OR REPLACE FUNCTION public.request_seat(
  p_room_id text,
  p_seat_id text,
  p_player_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_holder text;
BEGIN
  DELETE FROM public.seat_locks
   WHERE room_id = p_room_id
     AND seat_id = p_seat_id
     AND heartbeat_at < now() - interval '15 seconds';

  DELETE FROM public.seat_locks
   WHERE room_id = p_room_id
     AND player_id = p_player_id
     AND seat_id <> p_seat_id;

  INSERT INTO public.seat_locks (room_id, seat_id, player_id)
  VALUES (p_room_id, p_seat_id, p_player_id)
  ON CONFLICT (room_id, seat_id) DO UPDATE SET heartbeat_at = now()
    WHERE public.seat_locks.player_id = EXCLUDED.player_id
  RETURNING player_id INTO v_holder;

  IF v_holder IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'SEAT_GRANTED', 'seatId', p_seat_id);
  END IF;

  SELECT player_id INTO v_holder
    FROM public.seat_locks
   WHERE room_id = p_room_id AND seat_id = p_seat_id;

  RETURN jsonb_build_object(
    'status', 'SEAT_DENIED',
    'seatId', p_seat_id,
    'holderId', v_holder
  );
END;
$$;

-- Refresh the lease. Returns true only when this player's row exists and was updated.
CREATE OR REPLACE FUNCTION public.heartbeat_seat(
  p_room_id text,
  p_seat_id text,
  p_player_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.seat_locks
     SET heartbeat_at = now()
   WHERE room_id = p_room_id
     AND seat_id = p_seat_id
     AND player_id = p_player_id;
  RETURN FOUND;
END;
$$;

-- Release every seat this player holds in the room (STAND_UP, disconnect, unload).
CREATE OR REPLACE FUNCTION public.release_seat(
  p_room_id text,
  p_player_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.seat_locks
   WHERE room_id = p_room_id
     AND player_id = p_player_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.request_seat(text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.heartbeat_seat(text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.release_seat(text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.request_seat(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.heartbeat_seat(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_seat(text, text) TO anon, authenticated;

COMMIT;
