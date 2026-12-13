import { Typography } from '@mui/material';
import AuthSocial from '../../sections/auth/AuthSocial';
import LoginForm from '../../sections/auth/LoginForm';
import '../../styles/login.scss';

const Login = () => {
    return (
        <div className="auth-page login-page">
            <Typography variant="h4" className="auth-page-title">Đăng nhập</Typography>
            <LoginForm />
            <AuthSocial />
        </div>
    );
};

export default Login;
