import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { NavigationGuardProvider } from './app/ui/NavigationGuard';
import { App } from './app/App';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './shared/queryClient';
import './assets/fonts/fonts.css';
import './app/design-tokens.css';
import './app/app.css';
import './app/ui.css';
import './app/finmate-theme.css';
import './app/settings-layout.css';

document.documentElement.classList.toggle('dark', localStorage.getItem('theme') === 'dark');

// Deploy mới đổi tên file của từng màn: tab mở từ trước gọi file không còn nữa. Tải lại để lấy bản mới.
// Chỉ một lần trong 10 giây: file thiếu thật thì để lỗi hiện ra thay vì tải lại mãi.
window.addEventListener('vite:preloadError',event=>{
  if(Date.now()-Number(sessionStorage.getItem('finmate_chunk_reload'))<10_000)return;
  sessionStorage.setItem('finmate_chunk_reload',String(Date.now()));
  event.preventDefault();location.reload();
});

const router=createBrowserRouter([{path:'*',element:<NavigationGuardProvider><App/></NavigationGuardProvider>}]);
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider></React.StrictMode>
);
