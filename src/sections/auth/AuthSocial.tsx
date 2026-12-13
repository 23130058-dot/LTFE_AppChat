import { Divider, IconButton } from '@mui/material';
import { GithubLogo, GoogleLogo, TwitterLogo } from 'phosphor-react';

export default function AuthSocial() {
    return (
        <div className="auth-social">
            <Divider className="auth-social-divider">HOẶC</Divider>
            <div className="auth-social-icons">
                <IconButton aria-label="Google"><GoogleLogo color="#DF3E30" /></IconButton>
                <IconButton aria-label="GitHub" color="inherit"><GithubLogo /></IconButton>
                <IconButton aria-label="Twitter"><TwitterLogo color="#1C9CEA" /></IconButton>
            </div>
        </div>
    );
}
