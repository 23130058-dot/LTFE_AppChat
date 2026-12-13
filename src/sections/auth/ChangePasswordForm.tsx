import { useState } from 'react';
import { Alert, Button, IconButton, InputAdornment } from '@mui/material';
import { Eye, EyeSlash } from 'phosphor-react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as Yup from 'yup';
import FormProvider from '../../components/hook-form/FormProvider';
import { RHFTextField } from '../../components/hook-form';
import { ensureSocketAuthenticated, requestAuth } from '../../services/appChatSocket';
import { getCurrentUser, getLoginCode } from '../../services/profileStorage';
import '../../styles/login.scss';

type ChangePasswordValues = {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
};

const schema = Yup.object({
    currentPassword: Yup.string().required('Vui lòng nhập mật khẩu hiện tại'),
    newPassword: Yup.string()
        .min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự')
        .notOneOf([Yup.ref('currentPassword')], 'Mật khẩu mới phải khác mật khẩu hiện tại')
        .required('Vui lòng nhập mật khẩu mới'),
    confirmPassword: Yup.string()
        .oneOf([Yup.ref('newPassword')], 'Mật khẩu xác nhận không khớp')
        .required('Vui lòng xác nhận mật khẩu mới'),
});

export default function ChangePasswordForm() {
    const [visible, setVisible] = useState({ current: false, next: false, confirm: false });
    const [apiError, setApiError] = useState('');
    const [success, setSuccess] = useState('');
    const navigate = useNavigate();

    const methods = useForm<ChangePasswordValues>({
        resolver: yupResolver(schema) as never,
        defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
    });

    const toggleVisibility = (field: keyof typeof visible) => {
        setVisible((previous) => ({ ...previous, [field]: !previous[field] }));
    };

    const onSubmit = async ({ currentPassword, newPassword }: ChangePasswordValues) => {
        const user = getCurrentUser();
        const loginCode = getLoginCode(user);
        setApiError('');
        setSuccess('');

        if (!user || !loginCode) {
            setApiError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
            return;
        }

        try {
            // Xác thực lại trên đúng kết nối WebSocket hiện tại trước khi
            // gửi yêu cầu đổi mật khẩu (đặc biệt sau khi socket tự reconnect).
            await ensureSocketAuthenticated(user, loginCode);

            await requestAuth('CHANGE_PASSWORD', {
                user,
                currentPassword,
                newPassword,
            });

            setSuccess('Đổi mật khẩu thành công.');
            methods.reset();
            window.setTimeout(() => navigate('/settings'), 1200);
        } catch (error) {
            setApiError(
                error instanceof Error
                    ? error.message
                    : 'Không thể đổi mật khẩu. Vui lòng thử lại.',
            );
        }
    };

    const visibilityAdornment = (field: keyof typeof visible) => (
        <InputAdornment position="end">
            <IconButton
                aria-label={visible[field] ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                onClick={() => toggleVisibility(field)}
                edge="end"
            >
                {visible[field] ? <Eye /> : <EyeSlash />}
            </IconButton>
        </InputAdornment>
    );

    return (
        <FormProvider methods={methods} onSubmit={onSubmit}>
            <div className="auth-form change-password-form">
                {apiError && <Alert severity="error">{apiError}</Alert>}
                {success && <Alert severity="success">{success}</Alert>}

                <RHFTextField<ChangePasswordValues>
                    name="currentPassword"
                    label="Mật khẩu hiện tại"
                    type={visible.current ? 'text' : 'password'}
                    autoComplete="current-password"
                    slotProps={{ input: { endAdornment: visibilityAdornment('current') } }}
                />
                <RHFTextField<ChangePasswordValues>
                    name="newPassword"
                    label="Mật khẩu mới"
                    type={visible.next ? 'text' : 'password'}
                    autoComplete="new-password"
                    slotProps={{ input: { endAdornment: visibilityAdornment('next') } }}
                />
                <RHFTextField<ChangePasswordValues> name="confirmPassword"
                                                    label="Xác nhận mật khẩu mới"
                                                    type={visible.confirm ? 'text' : 'password'}
                                                    autoComplete="new-password"
                                                    slotProps={{ input: { endAdornment: visibilityAdornment('confirm') } }}
                />

                <Button fullWidth size="large" type="submit" variant="contained" disabled={methods.formState.isSubmitting}>
                    {methods.formState.isSubmitting ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
                </Button>
            </div>
        </FormProvider>
    );
}
