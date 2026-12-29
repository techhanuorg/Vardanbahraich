import React, { createContext, useContext, useState } from 'react';
import api from '../services/api';
import { ROLES, getRoleLabel, canAccessPath, canPerformAction } from '../utils/rbac';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('techhanu_user');
      const token = localStorage.getItem('techhanu_token');
      if (!saved || !token || token === 'null' || token === 'undefined') {
        localStorage.removeItem('techhanu_user');
        localStorage.removeItem('techhanu_token');
        return null;
      }
      const parsed = JSON.parse(saved);
      if (!parsed || parsed.email === 'admin@techhanuhospital.com' || parsed.email === 'superadmin@techhanu.com') {
        localStorage.removeItem('techhanu_user');
        localStorage.removeItem('techhanu_token');
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  });

  const [activeHospitalId, setActiveHospitalId] = useState(() => {
    return localStorage.getItem('techhanu_hospital_id') || 'hosp_techhanu_001';
  });

  const login = async (username, password) => {
    try {
      const cleanUsername = String(username || '').trim();
      const res = await api.post('/auth/login', {
        username: cleanUsername,
        email: cleanUsername,
        password
      });
      if (res.data?.success && res.data?.data?.token) {
        const { token, user: loggedUser } = res.data.data;
        localStorage.setItem('techhanu_token', token);
        localStorage.setItem('techhanu_user', JSON.stringify(loggedUser));
        localStorage.setItem('techhanu_hospital_id', loggedUser.hospital_id || 'hosp_techhanu_001');
        setUser(loggedUser);
        setActiveHospitalId(loggedUser.hospital_id || 'hosp_techhanu_001');
        return { success: true, user: loggedUser };
      }
      return { success: false, message: res.data?.message || 'Invalid username or password' };
    } catch (e) {
      const message =
        e.response?.data?.error?.message ||
        e.response?.data?.message ||
        'Invalid username or password';
      return { success: false, message };
    }
  };

  const logout = () => {
    localStorage.removeItem('techhanu_token');
    localStorage.removeItem('techhanu_user');
    setUser(null);
  };

  const switchHospitalContext = (hospId) => {
    localStorage.setItem('techhanu_hospital_id', hospId);
    setActiveHospitalId(hospId);
  };

  const authHeader = () => {
    const token = localStorage.getItem('techhanu_token');
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'x-hospital-id': activeHospitalId || localStorage.getItem('techhanu_hospital_id') || 'hosp_techhanu_001',
      ...(user?.role ? { 'x-user-role': user.role } : {}),
      ...(user?.doctor_id ? { 'x-doctor-id': user.doctor_id } : {})
    };
  };

  const role = user?.role || ROLES.HOSPITAL_ADMIN;

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        roleLabel: getRoleLabel(role),
        activeHospitalId,
        login,
        logout,
        switchHospitalContext,
        authHeader,
        canAccess: (path) => canAccessPath(role, path),
        canAction: (actionKey) => canPerformAction(role, actionKey)
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
