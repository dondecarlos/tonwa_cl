# Role Permission Matrix - TONWA GYM

## Overview
Complete matrix of roles, permissions, and access levels in the TONWA GYM application.

## Available Roles

From `lib/auth.ts` and component analysis:
- `administrador` - Full administrative access
- `digitador` - Data entry/management operator
- `usuario` - Standard end user (read-only for most operations)

## Permission Matrix

| Operation/Endpoint | administrador | digitador | usuario |
|-------------------|--------------|-----------|---------|
| **Authentication** | | | |
| Login (any credentials) | ✅ | ✅ | ✅ |
| View auth status | ✅ | ✅ | ✅ |
| Logout | ✅ | ✅ | ✅ |
| **User Management** | | | |
| List all users (`GET /api/usuarios`) | ✅ | ✅ | ❌ |
| Create user (`POST /api/usuarios`) | ✅ | ✅ | ❌ |
| Update user (`PUT /api/usuarios/[id]`) | ✅ | ✅ (own only) | ❌ |
| Delete user (`DELETE /api/usuarios/[id]`) | ✅ | ⚠️ (own) | ❌ |
| **Space/Reservation Management** | | | |
| List spaces (`GET /api/espacios`) | ✅ | ✅ | ✅ |
| Create reservation (`POST /api/reservas-espacios`) | ✅ | ✅ | ✅ (own only) |
| View reservations (`GET /api/reservas-espacios`) | ✅ | ✅ | ✅ (own only) |
| Cancel own reservation (`DELETE /api/reservas-espacios/[id]`) | ✅ | ✅ | ✅ (own) |
| Cancel admin reservation (`DELETE /api/reservas-espacios/[id]`) | ✅ | ❌ | ❌ |
| **Configuration** | | | |
| List parameters (`GET /api/parametros`) | ✅ | ❌ | ❌ |
| Update parameters (`PUT /api/parametros`) | ✅ | ❌ | ❌ |
| **Special Dates** | | | |
| List special dates (`GET /api/dias-especiales`) | ✅ | ✅ | ❌ |
| Create special date | ✅ | ❌ | ❌ |
| **Dashboard/Stats** | | | |
| View dashboard (`/app`) | ✅ | ✅ | ✅ |
| View stats panels | ✅ | ✅ | ✅ |
| **Authentication** | | | |
| Access protected routes | ✅ | ✅ | ✅ (limited) |
| Session management | ✅ | ✅ | ✅ |

## Detailed Role Descriptions

### `administrador` (Administrator)
**Full system access**:
- ✅ Create, update, delete any user
- ✅ Configure system parameters (capacity, hours, etc.)
- ✅ Create and manage special dates
- ✅ View all reservations regardless of user
- ✅ Cancel any reservation including others'
- ✅ Full access to all API endpoints
- ✅ Modify any configuration
- ⚠️ Can modify system-wide settings that affect all users

**Frontend indicators** (`ReservasPanel.tsx` line 50):
```typescript
const canDelete = user.rol === 'administrador' || user.rol === 'digitador';
```
- Administrador can delete any reservation
- Digitador can also delete reservations
- Usuario cannot delete reservations

### `digitador` (Data Entry Operator)
**Limited management access**:
- ✅ Create own reservations
- ✅ Cancel own reservations
- ✅ List users (but not modify others freely)
- ✅ Access to configuration panel
- ✅ Moderate user management (own records)
- ❌ Cannot delete admin reservations (may depend on implementation)
- ❌ Cannot modify system parameters freely
- ❌ Cannot create/modify special dates typically

**Frontend indicators**:
- Can see/delete own reservations in `ReservasPanel`
- Can manage users in `UsuariosPanel` 
- Has role selection in user creation

### `usuario` (Standard User)
**Read/basic write access only**:
- ✅ Create own reservations
- ✅ View own reservations
- ✅ Cancel own reservations
- ✅ View spaces list
- ✅ View dashboard after login
- ❌ Cannot list all users
- ❌ Cannot create other users
- ❌ Cannot update user records
- ❌ Cannot delete reservations
- ❌ Cannot modify configuration
- ❌ Cannot create special dates
- ❌ Cannot access admin-only features

**Frontend indicators**:
- Cannot see delete buttons in reservation table (unless own)
- Limited form options
- No role selection

## RBAC Enforcement Analysis

### Frontend Enforcement (from code)
1. **Button visibility** - `canDelete` check in `ReservasPanel.tsx:50`
   ```typescript
   const canDelete = user.rol === 'administrador' || user.rol === 'digitador';
   ```
   - Delete button only shows for admins/digitadores
   - Hidden for usuarios

2. **Form permissions** - `UsuariosPanel.tsx` role selection
   - All roles can create users but with different capabilities
   - Edit modal shows role change for all roles

3. **Navbar/Sidebar** - `Sidebar.tsx` likely has role-based visibility

### Backend Enforcement (from API route analysis)
1. **Authentication middleware** - All `/api/` routes require valid session
2. **Role checks** - Expected in each endpoint (currently partially implemented)
3. **TODO in code** - Many endpoints have "TODO: Verificar JWT" comments
4. **Memory store fallback** - Tests bypass auth checks in some cases

### Security Assessment

**✅ What works**:
- Frontend hides unauthorized buttons based on role
- Forms validate role-appropriate fields

**⚠️ What needs verification**:
- Backend actually rejects unauthorized operations
- A user can manually send POST/PUT/DELETE requests via curl/Postman
- Whether frontend hiding = actual security or just UI convenience

**❌ Potential security gaps**:
- If backend doesn't check roles, users can curl/admin APIs directly
- Token manipulation (change rol in payload)
- Session fixation vulnerabilities
- Cross-user reservation access

**Required Verification**:
1. Try accessing `/api/usuarios` as `usuario` role - should return 403 or empty
2. Try creating user as `digitador` - should work or fail based on implementation
3. Try canceling another user's reservation as `usuario` - should fail at backend
4. Verify backend role checks exist beyond frontend visibility

## Test Priority by Role

| Priority | Role | Focus Areas |
|----------|------|-------------|
| P0 | administrador | Full access verification, user management, configuration |
| P1 | digitador | Reservation management, own user modification, limited config |
| P2 | usuario | Basic reservation creation, own data, read-only access |