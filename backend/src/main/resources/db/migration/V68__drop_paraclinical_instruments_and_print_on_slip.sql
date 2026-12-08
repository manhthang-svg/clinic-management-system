-- UC-67, UC-68: removes what the printed result slips do not have and no use case maintains.

-- The instrument catalog (V54) has no screen or API to add instruments, and the clinic's slips print no
-- instrument, so the picker never showed. Drop the links from the results first, then the catalog.
ALTER TABLE lab_result_items
    DROP CONSTRAINT fk_lab_result_items_instrument,
    DROP CONSTRAINT ck_lab_result_items_instrument_result_type,
    DROP COLUMN instrument_id,
    DROP COLUMN instrument_result_type,
    DROP COLUMN instrument_name_snapshot;

ALTER TABLE imaging_results
    DROP CONSTRAINT fk_imaging_results_instrument,
    DROP CONSTRAINT ck_imaging_results_instrument_result_type,
    DROP COLUMN instrument_id,
    DROP COLUMN instrument_result_type,
    DROP COLUMN instrument_name_snapshot;

DROP TABLE paraclinical_instruments;

-- Which images are printed follows a fixed rule (endoscopy: the first four, ultrasound: the first two);
-- print_on_slip (V32) was always TRUE and nothing changed it.
ALTER TABLE imaging_result_images
    DROP COLUMN print_on_slip;
