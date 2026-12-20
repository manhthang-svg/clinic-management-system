import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './apis/apiError';
import { apiClient } from './apis/session';
import { SessionManager } from './apis/sessionManager';
import { App } from './App';

function manager(api) {
    return new SessionManager({
        api: {
            login: vi.fn(),
            refresh: vi.fn(),
            logout: vi.fn().mockResolvedValue(undefined),
            ...api,
        },
        lock: (_name, callback) => callback(),
        setTimer: () => undefined,
        clearTimer: () => undefined,
    });
}

describe('App', () => {
    const adminSession = {
        accessToken: 'admin-access',
        expiresAt: '2026-10-14T08:15:00Z',
        passwordChangeRequired: false,
        account: { id: 'admin-1', username: 'admin', fullName: 'Administrator', role: 'ADMIN' },
    };

    it.each(['/', '/login'])('opens the dashboard for an authenticated admin at %s', async (path) => {
        const sessionManager = manager({ refresh: vi.fn().mockResolvedValue(adminSession) });
        const router = createMemoryRouter([
            { path: '*', element: <App sessionManager={sessionManager} /> },
        ], { initialEntries: [path] });
        render(<RouterProvider router={router} />);

        expect(await screen.findByRole('heading', { name: 'Tổng quan' })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/admin/dashboard');
        expect(router.state.historyAction).toBe('REPLACE');
    });

    it.each([
        ['CASHIER', '/cashier/payments'],
        ['RECEPTIONIST', '/receptionist/patients'],
        ['DOCTOR', '/doctor/appointments'],
        ['TECHNICIAN', '/technician/queue'],
    ])('redirects an authenticated %s from /login to %s', async (role, destination) => {
        const sessionManager = manager({
            refresh: vi.fn().mockResolvedValue({
                ...adminSession,
                account: { id: 'staff-1', username: 'staff', fullName: 'Staff', role },
            }),
        });
        const router = createMemoryRouter([
            { path: '*', element: <App sessionManager={sessionManager} /> },
        ], { initialEntries: ['/login'] });
        render(<RouterProvider router={router} />);

        await waitFor(() => expect(router.state.location.pathname).toBe(destination));
        expect(router.state.historyAction).toBe('REPLACE');
        expect(screen.queryByRole('heading', { name: 'Đăng nhập' })).not.toBeInTheDocument();
        expect(screen.queryByText('Không tìm thấy trang')).not.toBeInTheDocument();
    });

    it('opens the dashboard after admin login', async () => {
        const sessionManager = manager({
            refresh: vi.fn().mockRejectedValue(new ApiError('Unauthorized', { status: 401 })),
            login: vi.fn().mockResolvedValue(adminSession),
        });
        const router = createMemoryRouter([
            { path: '*', element: <App sessionManager={sessionManager} /> },
        ], { initialEntries: ['/login'] });
        render(<RouterProvider router={router} />);
        await screen.findByRole('heading', { name: 'Đăng nhập' });
        await userEvent.type(screen.getByLabelText('Tên đăng nhập'), 'admin');
        await userEvent.type(screen.getByLabelText('Mật khẩu'), 'test-password');
        await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

        expect(await screen.findByRole('heading', { name: 'Tổng quan' }, { timeout: 2000 })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/admin/dashboard');
        expect(screen.queryByText('Không tìm thấy trang')).not.toBeInTheDocument();
    });

    it.each([
        ['ADMIN', '/admin/dashboard', '/cashier'],
        ['CASHIER', '/cashier/payments', '/admin/accounts'],
        ['RECEPTIONIST', '/receptionist/patients', '/admin/accounts'],
        ['DOCTOR', '/doctor/appointments', '/admin/accounts'],
        ['TECHNICIAN', '/technician/queue', '/admin/accounts'],
    ].flatMap(([role, destination, forbiddenPath]) => [
        [role, '/404', destination, 'Quay về trang chủ'],
        [role, '/missing-page', destination, 'Quay về trang chủ'],
        [role, forbiddenPath, destination, 'Về trang chủ'],
    ]))('returns %s from %s to %s using the home link', async (role, path, destination, linkName) => {
        const sessionManager = manager({
            refresh: vi.fn().mockResolvedValue({
                ...adminSession,
                account: { id: 'staff-1', username: 'staff', fullName: 'Staff', role },
            }),
        });
        const router = createMemoryRouter([
            { path: '*', element: <App sessionManager={sessionManager} /> },
        ], { initialEntries: [path] });
        render(<RouterProvider router={router} />);

        await userEvent.click(await screen.findByRole('link', { name: linkName }));

        await waitFor(() => expect(router.state.location.pathname).toBe(destination));
        expect(screen.queryByText('Không tìm thấy trang')).not.toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Không có quyền truy cập' })).not.toBeInTheDocument();
    });

    it('shows the login page when no session can be restored', async () => {
        const sessionManager = manager({
            refresh: vi.fn().mockRejectedValue(new ApiError('Unauthorized', { status: 401 })),
        });
        render(<MemoryRouter><App sessionManager={sessionManager}/></MemoryRouter>);
        expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    });
    it('restores an existing doctor session and opens the waiting list', async () => {
        const sessionManager = manager({
            refresh: vi.fn().mockResolvedValue({
                accessToken: 'access-1',
                tokenType: 'Bearer',
                expiresAt: '2026-10-14T08:15:00Z',
                passwordChangeRequired: false,
                account: { id: 'id-1', username: 'dr.an', fullName: 'Nguyễn An', role: 'DOCTOR' },
            }),
        });
        render(<MemoryRouter><App sessionManager={sessionManager}/></MemoryRouter>);
        expect(await screen.findByRole('heading', { name: 'Quản lý khám bệnh' })).toBeInTheDocument();
    });
    it('lets a non-admin view and update their own profile', async () => {
        const sessionManager = manager({
            refresh: vi.fn().mockResolvedValue({
                accessToken: 'access-1',
                tokenType: 'Bearer',
                expiresAt: '2026-10-14T08:15:00Z',
                passwordChangeRequired: false,
                account: { id: 'id-1', username: 'dr.an', fullName: 'Nguyễn An', role: 'DOCTOR' },
            }),
        });
        const profile = {
            username: 'dr.an', fullName: 'Nguyễn An', role: 'DOCTOR', status: 'ACTIVE',
            phoneNumber: '0901234567', phone: '0901234567', email: 'an@clinic.test',
        };
        const accountApi = {
            profile: vi.fn().mockResolvedValue(profile),
            updateProfile: vi.fn().mockResolvedValue({ ...profile, phone: '0912345678', phoneNumber: '0912345678' }),
        };
        render(<MemoryRouter><App sessionManager={sessionManager} accountApi={accountApi}/></MemoryRouter>);
        await userEvent.click(await screen.findByRole('button', { name: 'Hồ sơ cá nhân' }));
        expect(await screen.findByRole('heading', { name: 'Hồ sơ cá nhân' })).toBeInTheDocument();
        const phone = screen.getByLabelText(/Số điện thoại/);
        await userEvent.clear(phone);
        await userEvent.type(phone, '0912345678');
        await userEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/ }));
        expect(accountApi.updateProfile).toHaveBeenCalledWith('0912345678', 'an@clinic.test');
    });
    it('forces a password change first and drops the restriction afterwards', async () => {
        vi.spyOn(apiClient, 'request').mockImplementation(async (path) => {
            if (path === '/me/profile') return { fullName: 'Nguyễn An' };
            if (path.startsWith('/visits/doctor-queue?')) {
                return {
                    visits: {
                        content: [],
                        page: { number: 0, size: 10, totalElements: 0, totalPages: 0 },
                    },
                };
            }
            throw new Error(`Unexpected API request: ${path}`);
        });
        const sessionManager = manager({
            refresh: vi
                .fn()
                .mockResolvedValueOnce({
                accessToken: 'temp-token',
                tokenType: 'Bearer',
                expiresAt: '2026-10-14T08:15:00Z',
                passwordChangeRequired: true,
                account: { id: 'id-1', username: 'dr.an', fullName: 'Nguyễn An', role: 'DOCTOR' },
            })
                .mockResolvedValueOnce({
                accessToken: 'fresh-token',
                tokenType: 'Bearer',
                expiresAt: '2026-10-14T08:15:00Z',
                passwordChangeRequired: false,
                account: { id: 'id-1', username: 'dr.an', fullName: 'Nguyễn An', role: 'DOCTOR' },
            }),
        });
        const accountApi = {
            changePassword: vi.fn().mockResolvedValue(undefined),
        };
        render(<MemoryRouter><App sessionManager={sessionManager} accountApi={accountApi}/></MemoryRouter>);
        expect(await screen.findByRole('alert')).toHaveTextContent('Bạn phải đổi mật khẩu trước khi tiếp tục.');
        expect(screen.getByRole('heading', { name: 'Đổi mật khẩu' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Đổi mật khẩu' })).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại'), { target: { value: 'temporary-pass' } });
        fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'brand-new-password' } });
        fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu mới'), { target: { value: 'brand-new-password' } });
        await userEvent.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
        expect(accountApi.changePassword).toHaveBeenCalledWith('temporary-pass', 'brand-new-password');
        expect(await screen.findByRole('status')).toHaveTextContent('Đổi mật khẩu thành công.');
        expect(await screen.findByRole('heading', { name: 'Chưa có dữ liệu để hiển thị.' })).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Đổi mật khẩu' })).not.toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
    it('keeps the admin layout while changing the password', async () => {
        const sessionManager = manager({
            refresh: vi.fn().mockResolvedValue({
                accessToken: 'temp-token',
                tokenType: 'Bearer',
                expiresAt: '2026-10-14T08:15:00Z',
                passwordChangeRequired: true,
                account: { id: 'admin-1', username: 'admin', fullName: 'Administrator', role: 'ADMIN' },
            }),
        });
        const accountApi = { changePassword: vi.fn() };

        render(<MemoryRouter><App sessionManager={sessionManager} accountApi={accountApi}/></MemoryRouter>);

        expect(await screen.findByRole('heading', { name: 'Đổi mật khẩu' })).toBeInTheDocument();
        expect(screen.getByText('METPH')).toBeInTheDocument();
        expect(screen.queryByText('Clinic Management System')).not.toBeInTheDocument();
    });
    it('opens service management from the admin services route', async () => {
        const sessionManager = manager({
            refresh: vi.fn().mockResolvedValue({
                accessToken: 'access-token',
                tokenType: 'Bearer',
                expiresAt: '2026-10-14T08:15:00Z',
                passwordChangeRequired: false,
                account: { id: 'admin-1', username: 'admin', fullName: 'Administrator', role: 'ADMIN' },
            }),
        });

        render(
          <MemoryRouter initialEntries={['/admin/services']}>
            <App sessionManager={sessionManager}/>
          </MemoryRouter>,
        );

        expect(await screen.findByRole('heading', { name: 'Quản lý dịch vụ và giá' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Dịch vụ' })).toHaveAttribute('aria-current', 'page');
        expect(screen.queryByRole('heading', { name: 'Quản lý tài khoản' })).not.toBeInTheDocument();
    });
    it.each(['/admin/accounts', '/admin/accounts/real-account-id'])(
        'shows MSG13 instead of 404 when a cashier opens %s directly',
        async (path) => {
            const sessionManager = manager({
                refresh: vi.fn().mockResolvedValue({
                    accessToken: 'cashier-token',
                    tokenType: 'Bearer',
                    expiresAt: '2026-10-14T08:15:00Z',
                    passwordChangeRequired: false,
                    account: {
                        id: 'cashier-1',
                        username: 'tn.vuthiyen',
                        fullName: 'Vũ Thị Yến',
                        role: 'CASHIER',
                    },
                }),
            });
            const accountApi = {
                list: vi.fn(),
                detail: vi.fn(),
            };

            render(
                <MemoryRouter initialEntries={[path]}>
                    <App sessionManager={sessionManager} accountApi={accountApi} />
                </MemoryRouter>,
            );

            expect(await screen.findByRole('heading', { name: 'Không có quyền truy cập' })).toBeInTheDocument();
            expect(screen.getByRole('alert')).toHaveTextContent(
                'Bạn không có quyền thực hiện thao tác này.',
            );
            expect(screen.queryByText('404 - Không tìm thấy trang')).not.toBeInTheDocument();
            expect(accountApi.list).not.toHaveBeenCalled();
            expect(accountApi.detail).not.toHaveBeenCalled();
        },
    );
    it.each([
        ['ADMIN', '/admin/accounts', true],
        ['DOCTOR', '/doctor/appointments', false],
    ])('replaces the %s URL with /login on logout', async (role, path, passwordChangeRequired) => {
        const sessionManager = manager({
            refresh: vi.fn().mockResolvedValue({
                accessToken: 'access-1',
                tokenType: 'Bearer',
                expiresAt: '2026-10-14T08:15:00Z',
                passwordChangeRequired,
                account: { id: 'id-1', username: 'staff', fullName: 'Staff', role },
            }),
        });
        const router = createMemoryRouter([
            { path: '*', element: <App sessionManager={sessionManager} /> },
        ], { initialEntries: [`${path}?page=2#details`] });
        render(<RouterProvider router={router} />);
        const logout = await screen.findByRole('button', { name: 'Đăng xuất' });
        await userEvent.click(logout);
        expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
        expect(sessionManager.getAccessToken()).toBeNull();
        expect(router.state.location).toMatchObject({ pathname: '/login', search: '', hash: '', state: null });
        expect(router.state.historyAction).toBe('REPLACE');
    });
    it('redirects an anonymous session away from a protected URL', async () => {
        const sessionManager = manager({
            refresh: vi.fn().mockRejectedValue(new ApiError('Unauthorized', { status: 401 })),
        });
        const router = createMemoryRouter([
            { path: '*', element: <App sessionManager={sessionManager} /> },
        ], { initialEntries: ['/admin/accounts?search=staff#details'] });
        render(<RouterProvider router={router} />);

        expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
        expect(router.state.location).toMatchObject({ pathname: '/login', search: '', hash: '', state: null });
        expect(router.state.historyAction).toBe('REPLACE');
    });
    it('redirects an expired session and keeps its expiry notice', async () => {
        const sessionManager = manager({
            refresh: vi.fn().mockResolvedValue({
                accessToken: 'access-1',
                expiresAt: '2026-10-14T08:15:00Z',
                passwordChangeRequired: true,
                account: { id: 'admin-1', fullName: 'Administrator', role: 'ADMIN' },
            }),
        });
        const router = createMemoryRouter([
            { path: '*', element: <App sessionManager={sessionManager} /> },
        ], { initialEntries: ['/admin/accounts'] });
        render(<RouterProvider router={router} />);
        await screen.findByRole('heading', { name: 'Đổi mật khẩu' });

        act(() => sessionManager.clear({ expired: true }));

        expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/login');
        expect(router.state.historyAction).toBe('REPLACE');
        expect(screen.getByText('Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.')).toBeInTheDocument();
    });
    it.each(['/payment/result', '/payment/success', '/payment/cancel'])(
        'keeps the public payment URL %s accessible without a session', async (path) => {
            const sessionManager = manager({
                refresh: vi.fn().mockRejectedValue(new ApiError('Unauthorized', { status: 401 })),
            });
            const router = createMemoryRouter([
                { path: '*', element: <App sessionManager={sessionManager} /> },
            ], { initialEntries: [`${path}?cancel=true`] });
            render(<RouterProvider router={router} />);

            expect(await screen.findByRole('heading', { name: 'Thanh toán chưa hoàn tất' })).toBeInTheDocument();
            expect(router.state.location.pathname).toBe(path);
            expect(router.state.location.search).toBe('?cancel=true');
            expect(screen.queryByRole('heading', { name: 'Đăng nhập' })).not.toBeInTheDocument();
        },
    );
});
