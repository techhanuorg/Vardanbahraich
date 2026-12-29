import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('techhanu_user');
    return saved ? JSON.parse(saved) : {
      id: 'usr_hosp_admin',
      name: 'Dr. Rajesh Verma',
      email: 'admin@techhanuhospital.com',
      role: 'HOSPITAL_ADMIN',
      hospital_id: 'hosp_techhanu_001'
    };
  });

  const [activeHospitalId, setActiveHospitalId] = useState(() => {
    return localStorage.getItem('techhanu_hospital_id') || 'hosp_techhanu_001';
  });

  const login = async (email, password) => {
    try {
      const res = await api.post('/auth/login', { email, password });
      if (res.data.success) {
        const { token, user: loggedUser } = res.data.data;
        localStorage.setItem('techhanu_token', token);
        localStorage.setItem('techhanu_user', JSON.stringify(loggedUser));
        localStorage.setItem('techhanu_hospital_id', loggedUser.hospital_id);
        setUser(loggedUser);
        setActiveHospitalId(loggedUser.hospital_id);
        return { success: true };
      }
    } catch (e) {
      // Demo fallback login
      const demoUser = {
        id: email.includes('super') ? 'usr_super_admin' : 'usr_hosp_admin',
        name: email.includes('super') ? 'Techhanu Super Admin' : 'Dr. Rajesh Verma',
        email,
        role: email.includes('super') ? 'SUPER_ADMIN' : 'HOSPITAL_ADMIN',
        hospital_id: 'hosp_techhanu_001'
      };
      localStorage.setItem('techhanu_user', JSON.stringify(demoUser));
      setUser(demoUser);
      return { success: true };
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
      'x-hospital-id': activeHospitalId || localStorage.getItem('techhanu_hospital_id') || 'hosp_techhanu_001'
    };
  };

  return (
    <AuthContext.Provider value={{ user, activeHospitalId, login, logout, switchHospitalContext, authHeader }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
