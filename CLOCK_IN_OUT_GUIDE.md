# Clock In/Out & Timesheet Integration Guide

## Overview
This document outlines the implementation of clock in/out functionality with automatic timesheet updates and network connectivity verification for the People-ESS network.

## Key Features Implemented

### 1. Network Connectivity Verification
**Location**: `src/app/hooks/useCompanyNetwork.ts`

The `useCompanyNetwork()` hook now provides:
- ✓ Real-time network status checking
- ✓ Support for People-ESS network (192.168.206.0/24)
- ✓ Multiple verification methods:
  - Server-side IP verification (primary)
  - Health endpoint checking
  - Public IP address verification
  - Domain allowlist checking
  - Localhost detection for development

**Configuration** (via environment variables):
```
VITE_COMPANY_DOMAINS=localhost
VITE_COMPANY_IP_PREFIXES=192.168.206.
VITE_COMPANY_NETWORK_VERIFIER_URL=http://localhost:4000/api/verify-ip
VITE_COMPANY_NETWORK_SSID=People-ESS
```

**Server Configuration** (`server/.env`):
```
PORT=4000
COMPANY_IP_PREFIXES=192.168.206.
COMPANY_NETWORK_SSID=People-ESS
```

### 2. Clock In/Out Functionality
**Location**: `src/app/components/TimesheetManagement.tsx`

Features:
- ✓ Network-gated clock in/out (requires connection to People-ESS)
- ✓ Real-time feedback with success/error messages
- ✓ Loading states during clock operations
- ✓ Visual status indicators (Connected/Disconnected)
- ✓ IP address display for debugging
- ✓ Automatic timesheet updates via Supabase

### 3. Data Persistence
**Location**: `src/app/contexts/TimesheetContext.tsx`

The timesheet context automatically:
- ✓ Saves clock-in entries to Supabase
- ✓ Records clock-out with duration calculation
- ✓ Calculates worked hours in minutes
- ✓ Syncs with database in real-time
- ✓ Maintains open/closed entry tracking

## Network Architecture

### IP Range Configuration
The People-ESS network operates on the 192.168.206.0/24 subnet:
- **Network SSID**: People-ESS
- **Protocol**: Wi-Fi 6 (802.11ax)
- **IP Range**: 192.168.206.1 - 192.168.206.254
- **Gateway**: 192.168.206.1
- **Frequency**: 5 GHz (Channel 112)

### Verification Flow
```
Client Clock In/Out Request
    ↓
1. Check if on company network
    ├─ Server-side verifier (primary) → Check IP against 192.168.206.x
    ├─ Health endpoint (secondary) → Company server ping
    ├─ Public IP verification (fallback) → Check against allowlist
    └─ Domain check (development) → localhost support
    ↓
2. If verified → Allow clock in/out
3. Save to Supabase with timestamp
4. Calculate duration on clock-out
5. Update timesheet automatically
    ↓
6. Show success/error feedback to user
```

## Usage Instructions

### For Employees
1. **Connect to Network**: Ensure you're connected to the "People-ESS" Wi-Fi network
2. **Check Status**: Look for the green "Connected to Company Network" banner
3. **Clock In**: Click the "Clock In" button (white button)
4. **Clock Out**: Click the "Clock Out" button (red button) when finishing work
5. **View Timesheet**: Recent entries appear in the "Recent Entries" table

### For Administrators
1. **Start Server**: `npm start` in the `server/` directory
2. **Configure Network**: Update `server/.env` with company IP prefixes
3. **Monitor Connections**: Server logs show which IPs are verified
4. **Review Data**: Check Supabase `timesheets` table for all entries

## Database Schema

### Timesheets Table
```sql
CREATE TABLE timesheets (
  id INT PRIMARY KEY,
  employee_id INT NOT NULL,
  clock_in TIMESTAMP NOT NULL,
  clock_out TIMESTAMP,
  duration_minutes INT,
  note TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);
```

## Data Flow

### Clock In Process
```
User clicks "Clock In"
  ↓
Check network status
  ↓
Verify People-ESS connection
  ↓
Create timesheet entry:
  - employee_id: current user
  - clock_in: current timestamp
  - note: optional
  ↓
Save to Supabase
  ↓
Update UI state (isClockedIn = true)
  ↓
Show success message
```

### Clock Out Process
```
User clicks "Clock Out"
  ↓
Check network status
  ↓
Find open entry (no clock_out yet)
  ↓
Calculate duration:
  - duration_minutes = (now - clock_in) / 60000
  ↓
Update timesheet entry:
  - clock_out: current timestamp
  - duration_minutes: calculated
  ↓
Update Supabase
  ↓
Update UI state (isClockedIn = false)
  ↓
Show success message
  ↓
Add to recent entries table
```

## Error Handling

### Network Not Available
- **Message**: "Not connected to company network (People-ESS)"
- **Action**: Clock in/out button is disabled
- **Solution**: Connect to People-ESS network and wait for verification

### Database Error
- **Message**: "Failed to clock [in/out]. Please try again."
- **Action**: Show error notification
- **Solution**: Check Supabase connection, retry operation

### Network Verification Timeout
- **Message**: "External Network - Clock in/out disabled"
- **Action**: Button remains disabled
- **Solution**: Wait for network check to complete or reconnect to network

## Monitoring & Debugging

### Console Logs
The system logs network checks to browser console:
```
[Network] Connected to company network (People-ESS): {inside: true, reason: 'ip_prefix_match', ip: '192.168.206.114'}
```

### Server Verification
Server logs IP verification requests:
```
POST /api/verify-ip
  ├─ Client IP: 192.168.206.114
  ├─ Result: MATCH (192.168.206.)
  └─ Response: {inside: true, reason: 'ip_prefix_match'}
```

### Timesheet Entries
All clock in/out entries are visible in:
1. **Supabase Dashboard**: `timesheets` table
2. **Recent Entries Table**: Last 10 entries in UI
3. **Weekly Timesheet**: Aggregated hours

## Troubleshooting

### Problem: "External Network - Clock in/out disabled"
**Causes**:
- Not connected to People-ESS network
- Using VPN that masks IP
- Network configuration issue

**Solutions**:
1. Verify Wi-Fi connection (SSID: People-ESS)
2. Check IP address (should be 192.168.206.x)
3. Disable VPN if active
4. Check network gateway (192.168.206.1)
5. Wait 30 seconds for network verification

### Problem: Clock in/out fails with database error
**Causes**:
- Supabase connection issue
- Database permissions
- Network connectivity during operation

**Solutions**:
1. Check Supabase status
2. Verify employee record exists
3. Check database permissions
4. Retry operation

### Problem: IP address not recognized
**Causes**:
- Using different network
- IP outside configured range
- Network changed

**Solutions**:
1. Verify correct network (People-ESS)
2. Check IP address (should start with 192.168.206.)
3. Reconnect to network
4. Check server configuration

## Testing the Implementation

### Manual Testing Checklist
- [ ] Employee can see network status banner
- [ ] Network status updates every 30 seconds
- [ ] Clock in disabled when not on company network
- [ ] Clock in/out works when connected to network
- [ ] Timesheet entry saved to Supabase
- [ ] Duration calculated correctly on clock out
- [ ] Recent entries update in real-time
- [ ] UI shows correct status (clocked in/out)
- [ ] Error messages appear for failures
- [ ] Success messages auto-dismiss

### Integration Testing
- [ ] Multiple users can clock in/out simultaneously
- [ ] Network switches properly detected
- [ ] Supabase real-time updates work
- [ ] Network verification endpoint responsive
- [ ] Database triggers calculate overtime correctly

## File Changes Summary

### New Files
- `src/.env` - Frontend environment variables
- `server/.env` - Server environment variables

### Modified Files
- `src/app/hooks/useCompanyNetwork.ts` - Enhanced network detection
- `src/app/components/TimesheetManagement.tsx` - Added network gating and feedback
- `src/app/contexts/TimesheetContext.tsx` - Already had persistence implemented
- `server/index.js` - Already has IP verification endpoint

## Configuration Checklist

- [ ] `server/.env` created with `COMPANY_IP_PREFIXES=192.168.206.`
- [ ] `src/.env` created with network configuration
- [ ] Supabase `timesheets` table exists
- [ ] Server running on port 4000
- [ ] CORS enabled on server
- [ ] Employees can access People-ESS network
- [ ] Network verification endpoint working

## Next Steps

1. **Deploy**: Push changes to production
2. **Test**: Verify network connectivity with test devices
3. **Monitor**: Check timesheet entries daily
4. **Optimize**: Adjust network verification timeout if needed
5. **Document**: Train employees on clock in/out process
