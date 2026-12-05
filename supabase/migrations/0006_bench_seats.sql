-- Extend seat_locks contract constraint to allow the two wooden bench seats
-- derived from OBJ_KaryaSelatan_Bench (Seat_Bench_01, Seat_Bench_02).

BEGIN;

ALTER TABLE public.seat_locks
  DROP CONSTRAINT IF EXISTS seat_locks_seat_id_contract;

ALTER TABLE public.seat_locks
  ADD CONSTRAINT seat_locks_seat_id_contract
  CHECK (seat_id IN (
    'Seat_Lounge_01', 'Seat_Lounge_02', 'Seat_Lounge_03', 'Seat_Lounge_04',
    'Seat_Courtyard_01', 'Seat_Courtyard_02', 'Seat_Courtyard_03',
    'Seat_Courtyard_04', 'Seat_Courtyard_05', 'Seat_Courtyard_06',
    'Seat_Bench_01', 'Seat_Bench_02'
  ));

COMMIT;
