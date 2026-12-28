-- Preserve 4-decimal hectare equivalents computed from acres.

alter table farms alter column area_hectares type numeric(12, 4);
alter table fields alter column area_hectares type numeric(12, 4);
alter table fields alter column area_value type numeric(12, 4);
