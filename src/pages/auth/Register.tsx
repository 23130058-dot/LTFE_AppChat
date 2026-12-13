import { Typography } from '@mui/material';
import RegisterForm from '../../sections/auth/RegisterForm';
import AuthSocial from '../../sections/auth/AuthSocial';
import '../../styles/login.scss';

const Register = () => {
    return (
        <div className="auth-page">
            <Typography variant="h4" className="auth-page-title">Tạo tài khoản</Typography>
            <RegisterForm />
            <Typography component="div" className="auth-caption">
                Bằng việc đăng ký, bạn đồng ý với các điều khoản sử dụng và chính sách bảo mật.
            </Typography>
            <AuthSocial />
        </div>
    );
};

export default Register;
