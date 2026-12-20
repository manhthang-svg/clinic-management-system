-- Simulated BHXH portal records (UC-74) copied from the shared cloud database on 2026-12-18.
-- Brings the demo server's card validity in line with local: every card 17/12/2026 -> 16/12/2027,
-- card 7000000101 kept expired (15/10/2026) for the expired-card case, new child card 7000000106 (100%).
-- Upserts by ma_so_bhxh; cards only on the demo server are left untouched. Safe to run more than once.
BEGIN;

INSERT INTO health_insurance_records (
    id, ma_so_bhxh, ma_the_bhyt, so_so_cu, ho_ten, ngay_sinh, loai_ngay_sinh, gioi_tinh,
    ma_tinh_ks, ma_huyen_ks, ma_xa_ks, dia_chi, ma_ho, ma_cskcb_bd, ten_cskcb_bd,
    gt_the_tu, gt_the_den, ngay_du_5_nam, ti_le_huong, trang_thai, error_code, identity_number)
VALUES
('0192a000-0007-7000-8000-000000000001','7000000001','DN4017000000001',NULL,'Nguyễn Văn Bình','19500312',0,1,'79','760','26734','12 Đường Số 1, Phường Bến Thành, TP. Hồ Chí Minh',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079050000001'),
('0192a000-0007-7000-8000-000000000002','7000000002','DN4017000000002',NULL,'Trần Thị Cẩm','19850725',0,2,'79','760','26734','12 Đường Số 1, Phường Bến Thành, TP. Hồ Chí Minh',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079185000002'),
('0192a000-0007-7000-8000-000000000003','7000000003','DN4017000000003',NULL,'Lê Văn Dũng','19581102',0,1,'79','760','26734','12 Đường Số 1, Phường Bến Thành, TP. Hồ Chí Minh',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079058000003'),
('0192a000-0007-7000-8000-000000000004','7000000004','DN4017000000004',NULL,'Phạm Thị Hoa','19900518',0,2,'79','760','26734','12 Đường Số 1, Phường Bến Thành, TP. Hồ Chí Minh',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079190000004'),
('0192a000-0007-7000-8000-000000000006','7000000005','DN4017000000005',NULL,'Vũ Thị Lan','19780214',0,2,'79','760','26734','12 Đường Số 1, Phường Bến Thành, TP. Hồ Chí Minh',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079178000006'),
('0192a000-0007-7000-8000-000000000007','7000000006','DN4017000000006',NULL,'Bùi Thị My','20100421',0,2,'79','760','26734','12 Đường Số 1, Phường Bến Thành, TP. Hồ Chí Minh',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079310000008'),
('0192a000-0007-7000-8000-000000000008','7000000007','DN4017000000007',NULL,'Nguyễn Thị Thảo','19951010',0,2,'79','760','26734','12 Đường Số 1, Phường Bến Thành, TP. Hồ Chí Minh',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079195000012'),
('01a178ac-dde8-7401-8d75-4ddb1d578073','7000000008','DN4017000000008',NULL,'Nguyen Van An','20000520',0,1,'79','760','26734','Ha Noi',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','012345678901'),
('01a1792e-ef1d-7cf3-a195-91ffbae4b70a','7000000009','DN4017000000009',NULL,'Nguyễn Văn Minh','20120711',0,1,'79','760','26734','Số 10, đường Test, xã Nam Vân',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','012345678902'),
('01a17c58-c142-7714-ae73-90a10a6a5d43','7000000010','DN4017000000010',NULL,'Nguyễn Văn An','20050707',0,1,'79','760','26734','Số 12, đường Hoa Ban, phường Minh Khai, Hà Nội',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','012345678903'),
('01a17c94-1dc8-75f8-a61b-f08fe40c8cea','7000000011','DN4017000000011',NULL,'Nguyễn jafogawg hảgh','20090305',0,1,'79','760','26734','Số 12, đường Hoa Ban, phường Minh Khai, Hà Nội',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','012345678904'),
('01a17cdd-0b8b-7cd0-8b0f-fe7cda991d4e','7000000012','DN4017000000012',NULL,'Nguyễn Văn An','19940707',0,1,'79','760','26734','Số 12, đường Hoa Ban, phường Minh Khai, Hà Nội',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','012345678905'),
('01a18777-4301-7308-8820-7b5d8566b5f1','7000000013','DN4017000000013',NULL,'ajsdfhklasd','20261022',0,1,'79','760','26734','asdgadfhbab',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','123456789111'),
('01a187dc-dcdc-7b77-b103-d44cdae155e1','7000000014','DN4017000000014',NULL,'asgasg','20261009',0,1,'79','760','26734','Số 12, đường Hoa Ban, phường Minh Khai, Hà Nội',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','012345678907'),
('01a18bfa-25a3-7757-ba99-40998d6e12c1','7000000015','DN4017000000015',NULL,'Nguyễn jafogawg hảgh','19940209',0,1,'79','760','26734','Số 12, đường Hoa Ban, phường Minh Khai, Hà Nội',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','012345678909'),
('01a18c1a-a771-7c9d-9dbf-28b78a0f816d','7000000016','DN4017000000016',NULL,'Nguyễn Văn Annnn','20010604',0,1,'79','760','26734','Số 12, đường Hoa Ban, phường Minh Khai, Hà Nội',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','012345678977'),
('d7c0b98b-e24b-4667-b7ec-df06b6dc94bf','7000000101','DN4017000000101',NULL,'Đinh Văn Hải','19700615',0,1,'79','760','26734','12 Lê Lợi',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2025-10-15','2026-10-15',NULL,80,1,'00','079099000101'),
('ccfc46f3-5cb3-4c6f-ae1c-d27a0eb2f23a','7000000102','DN4017000000102',NULL,'Phan Văn Lộc','19480220',0,1,'79','760','26734','12 Lê Lợi',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079048000102'),
('e167b69b-68d8-452e-bbd4-9a2b8ab2b299','7000000103','DN4017000000103',NULL,'Trịnh Thị Mai','19850909',0,2,'79','760','26734','12 Lê Lợi',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079185000103'),
('c3605715-0ee4-409d-9a53-c1377e39c4ca','7000000104','DN4017000000104',NULL,'Đỗ Văn Nam','19920418',0,1,'79','760','26734','12 Lê Lợi',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079092000104'),
('cabcf240-14f3-4641-996a-c6471326774e','7000000105','DN4017000000105',NULL,'Hoàng Minh Khôi','20200909',0,1,'79','760','26734','12 Lê Lợi',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2027-12-16',NULL,80,1,'00','079020000105'),
('01a28279-8528-7f2a-a31f-3af401be95f8','7000000106','TE1797000000106',NULL,'Nguyễn Minh Anh','20240315',0,2,'79','760','26734','12 Lê Lợi',NULL,'79014','Bệnh viện Đa khoa Sài Gòn','2026-12-17','2030-03-14',NULL,100,1,'00','079324000106')
ON CONFLICT (ma_so_bhxh) DO UPDATE SET
    ma_the_bhyt = EXCLUDED.ma_the_bhyt, so_so_cu = EXCLUDED.so_so_cu, ho_ten = EXCLUDED.ho_ten,
    ngay_sinh = EXCLUDED.ngay_sinh, loai_ngay_sinh = EXCLUDED.loai_ngay_sinh, gioi_tinh = EXCLUDED.gioi_tinh,
    ma_tinh_ks = EXCLUDED.ma_tinh_ks, ma_huyen_ks = EXCLUDED.ma_huyen_ks, ma_xa_ks = EXCLUDED.ma_xa_ks,
    dia_chi = EXCLUDED.dia_chi, ma_ho = EXCLUDED.ma_ho, ma_cskcb_bd = EXCLUDED.ma_cskcb_bd,
    ten_cskcb_bd = EXCLUDED.ten_cskcb_bd, gt_the_tu = EXCLUDED.gt_the_tu, gt_the_den = EXCLUDED.gt_the_den,
    ngay_du_5_nam = EXCLUDED.ngay_du_5_nam, ti_le_huong = EXCLUDED.ti_le_huong, trang_thai = EXCLUDED.trang_thai,
    error_code = EXCLUDED.error_code, identity_number = EXCLUDED.identity_number, updated_at = CURRENT_TIMESTAMP;

SELECT ma_so_bhxh, ho_ten, gt_the_tu, gt_the_den, ti_le_huong FROM health_insurance_records ORDER BY ma_so_bhxh;

COMMIT;
