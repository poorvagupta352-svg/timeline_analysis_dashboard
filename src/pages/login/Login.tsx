import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Paper,
    TextField,
    Typography,
} from '@mui/material';

import { useAuth } from '../../features/auth/AuthContext';
import { useNavigate } from 'react-router-dom';

const loginSchema = z.object({
    username: z.string().min(1, 'Username is required'),
    password: z.string().min(1, 'Password is required'),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function Login() {
    const [serverError, setServerError] = useState('');
    const { login } = useAuth();
    const navigate = useNavigate();

    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = useForm<LoginFormData>({
        resolver: zodResolver(loginSchema),
    });

    const onSubmit = async (data: LoginFormData) => {
        setServerError('');

        try {
            await login(data);
            navigate('/dashboard', { replace: true });
        } catch (error) {
            setServerError(
                error instanceof Error
                    ? error.message
                    : 'Unable to login. Please try again.',
            );
        }
    };

    return (
        <Box
            sx={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                p: 2,
            }}
        >
            <Paper
                elevation={3}
                sx={{
                    width: '100%',
                    maxWidth: 420,
                    p: 4,
                }}
            >
                <Typography variant="h5" component="h1" gutterBottom>
                    Login
                </Typography>

                <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mb: 3 }}
                >
                    Sign in to access the timeline dashboard.
                </Typography>

                {serverError && (
                    <Alert severity="error" sx={{ mb: 2 }}>
                        {serverError}
                    </Alert>
                )}

                <Box
                    component="form"
                    onSubmit={handleSubmit(onSubmit)}
                    noValidate
                >
                    <TextField
                        {...register('username')}
                        label="Username"
                        fullWidth
                        margin="normal"
                        error={Boolean(errors.username)}
                        helperText={errors.username?.message}
                        disabled={isSubmitting}
                    />

                    <TextField
                        {...register('password')}
                        type="password"
                        label="Password"
                        fullWidth
                        margin="normal"
                        error={Boolean(errors.password)}
                        helperText={errors.password?.message}
                        disabled={isSubmitting}
                    />

                    <Button
                        type="submit"
                        variant="contained"
                        fullWidth
                        sx={{ mt: 3 }}
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? (
                            <CircularProgress size={24} />
                        ) : (
                            'Login'
                        )}
                    </Button>
                </Box>
            </Paper>
        </Box>
    );
}