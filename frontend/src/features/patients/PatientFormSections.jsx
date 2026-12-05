import { countryOptions, ethnicityOptions, isForeigner, occupationOptions } from './usePatientForm';
import { clinicToday } from '../visits/useVisitForm';
import defaultAdministrativeUnitApi from './administrativeUnitApi';
import { Field, SelectField } from './PatientFormFields';
import { AdministrativeUnitFields } from './AdministrativeUnitFields';

const sections = [
    {
        title: '1. Thông tin cá nhân',
        description: 'Thông tin định danh và liên hệ của bệnh nhân.',
    },
    {
        title: '2. Thông tin hành chính',
        description: 'Dân tộc, nghề nghiệp và địa chỉ cư trú.',
    },
    {
        title: '3. Thông tin người thân',
        description: 'Thông tin liên hệ người thân khi cần thiết.',
    },
];

// 3 phan cua form; dau bat buoc SDT / nguoi than theo tuoi
export function PatientFormSections({
    form, fieldErrors, handleChange, handleBlur, adult, minor, needsIdentification = false,
    unitApi = defaultAdministrativeUnitApi,
}) {
    // BR-12, BR-83: tu 14 tuoi nguoi Viet can CCCD hoac ho chieu (dau * o ca hai), Ngoai kieu bat buoc ho chieu
    const foreigner = isForeigner(form);
    const cccdRequired = needsIdentification && !foreigner;
    const passportRequired = needsIdentification;
    let passportPlaceholder = 'Nếu có';
    if (needsIdentification) passportPlaceholder = foreigner ? 'Bắt buộc với Ngoại kiều' : 'Hoặc nhập CCCD';
    return (
        <>
                {/* 1. Thong tin ca nhan */}
                <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
                    <div className="mb-6 border-b border-slate-100 pb-4">
                        <h2 className="font-bold text-slate-800">
                            {sections[0].title}
                        </h2>
                        <p className="mt-1 text-xs text-slate-400">
                            {sections[0].description}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                        <Field
                            label="Họ và tên"
                            name="hoten"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            required
                            placeholder="Nhập họ và tên"
                        />

                        <Field
                            label="Ngày sinh"
                            name="ngaysinh"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            type="date"
                            required
                            max={clinicToday()}
                        />

                        <SelectField
                            label="Giới tính"
                            name="gioitinh"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            required
                            options={[
                                { value: '1', label: 'Nam' },
                                { value: '2', label: 'Nữ' },
                                { value: '3', label: 'Chưa xác định' },
                            ]}
                        />

                        <Field
                            label="CCCD"
                            name="cccdSo"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            inputMode="numeric"
                            maxLength={12}
                            required={cccdRequired}
                            // BR-83: Ngoai kieu khong co CCCD, o bi khoa
                            disabled={foreigner}
                            title={foreigner ? 'Ngoại kiều không có CCCD; nhập số hộ chiếu' : undefined}
                            placeholder={foreigner ? 'Ngoại kiều không có CCCD'
                                : cccdRequired ? '12 chữ số, hoặc nhập hộ chiếu' : '12 chữ số'}
                        />

                        <Field
                            label="Số hộ chiếu"
                            name="hochieuSo"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            required={passportRequired}
                            maxLength={15}
                            placeholder={passportPlaceholder}
                        />

                        <Field
                            label="Số điện thoại"
                            name="sodienthoai"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            type="tel"
                            required={adult}
                            maxLength={10}
                            placeholder="10 chữ số, bắt buộc từ 18 tuổi"
                        />

                        <Field
                            label="Email"
                            name="email"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            type="email"
                            autoComplete="off"
                            placeholder="Để gửi email nhắc lịch tái khám"
                        />

                        <SelectField
                            label="Dân tộc"
                            name="dantoc"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            required
                            options={ethnicityOptions(form.dantoc)}
                        />

                        <Field
                            label="Mã dân tộc"
                            name="dantocMa"
                            form={form}
                            errors={fieldErrors}
                            readOnly
                            disabled
                            title="Tự điền theo dân tộc đã chọn"
                            placeholder="Tự điền theo dân tộc"
                        />

                        <SelectField
                            label="Nhóm máu"
                            name="nhommau"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            options={[
                                { value: '', label: 'Chưa xác định' },
                                { value: 'A', label: 'A' },
                                { value: 'B', label: 'B' },
                                { value: 'AB', label: 'AB' },
                                { value: 'O', label: 'O' },
                            ]}
                        />

                        <Field
                            label="Yếu tố Rh"
                            name="yeutorh"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            maxLength={5}
                            placeholder="Ví dụ: Rh+"
                        />
                    </div>
                </section>

                {/* 2. Thong tin hanh chinh */}
                <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
                    <div className="mb-6 border-b border-slate-100 pb-4">
                        <h2 className="font-bold text-slate-800">
                            {sections[1].title}
                        </h2>
                        <p className="mt-1 text-xs text-slate-400">
                            {sections[1].description}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                        <SelectField
                            label="Nghề nghiệp"
                            name="nghenghiep"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            required
                            options={occupationOptions(form.nghenghiep)}
                        />

                        <Field
                            label="Nơi làm việc"
                            name="noilamviec"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            placeholder="Tên cơ quan hoặc nơi làm việc"
                        />

                        <SelectField
                            label="Quốc tịch"
                            name="ngoaikieu"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            required={isForeigner(form)}
                            // ho so cu co nuoc nhung khong phai ngoai kieu van mo de bo chon
                            disabled={!isForeigner(form) && !form.ngoaikieu}
                            title={isForeigner(form) ? undefined : 'Mặc định Việt Nam; chỉ chọn nước khác khi nghề nghiệp là Ngoại kiều'}
                            options={countryOptions(form.ngoaikieu, isForeigner(form))}
                        />

                        <AdministrativeUnitFields
                            form={form}
                            fieldErrors={fieldErrors}
                            handleChange={handleChange}
                            handleBlur={handleBlur}
                            required={!isForeigner(form)}
                            unitApi={unitApi}
                        />

                        <div className="md:col-span-2 xl:col-span-3">
                            <Field
                                label="Địa chỉ"
                                name="diachi"
                                form={form}
                                errors={fieldErrors}
                                onChange={handleChange}
                                onBlur={handleBlur}
                                required
                                placeholder="Số nhà, đường, thôn/xóm..."
                            />
                        </div>
                    </div>
                </section>

                {/* 3. Thong tin nguoi than */}
                <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
                    <div className="mb-6 border-b border-slate-100 pb-4">
                        <h2 className="font-bold text-slate-800">
                            {sections[2].title}
                        </h2>
                        <p className="mt-1 text-xs text-slate-400">
                            {sections[2].description}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                        <Field
                            label="Họ tên người thân"
                            name="hotennguoithan"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            required={minor}
                            placeholder="Họ tên người liên hệ"
                        />

                        <SelectField
                            label="Quan hệ"
                            name="nguoithanQuanhe"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            required={minor}
                            options={[
                                { value: '', label: 'Chọn quan hệ' },
                                { value: 'Bố', label: 'Bố' },
                                { value: 'Mẹ', label: 'Mẹ' },
                                { value: 'Vợ', label: 'Vợ' },
                                { value: 'Chồng', label: 'Chồng' },
                                { value: 'Con', label: 'Con' },
                                { value: 'Anh/chị/em', label: 'Anh/chị/em' },
                                { value: 'Khác', label: 'Khác' },
                            ]}
                        />

                        <Field
                            label="Số điện thoại người thân"
                            name="sodienthoainguoithan"
                            form={form}
                            errors={fieldErrors}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            type="tel"
                            required={minor}
                            maxLength={10}
                            placeholder={minor ? '10 chữ số, bắt buộc dưới 18 tuổi' : 'Số điện thoại liên hệ'}
                        />

                        <div className="md:col-span-2 xl:col-span-3">
                            <Field
                                label="Địa chỉ người thân"
                                name="diachinguoithan"
                                form={form}
                                errors={fieldErrors}
                                onChange={handleChange}
                                onBlur={handleBlur}
                                placeholder="Địa chỉ người thân"
                            />
                        </div>
                    </div>
                </section>
        </>
    );
}
