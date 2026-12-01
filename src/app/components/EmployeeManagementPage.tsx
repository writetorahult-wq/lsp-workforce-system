import { useState } from "react";
import {
  Users,
  UserPlus,
  Search,
  Filter,
  Edit2,
  Trash2,
  Mail,
  Phone,
  Calendar,
  Briefcase,
  MapPin,
  X,
  Check,
  Building2,
  Clock,
  AlertCircle,
  Eye,
  DollarSign,
} from "lucide-react";
import { useEmployees, Employee } from "../contexts/EmployeeContext";
import { useAuth } from "../contexts/AuthContext";
import { useTimesheets } from "../contexts/TimesheetContext";
import { PageHeader } from "./ui/PageHeader";
import { LOCATIONS } from "../lib/locations";

export function EmployeeManagementPage() {
  const { employees, addEmployee, updateEmployee, deleteEmployee, searchEmployees, reloadEmployees, loadError } =
    useEmployees();
  const { user } = useAuth();
  const { timesheets } = useTimesheets();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [assignedLeaderId, setAssignedLeaderId] = useState<number | null>(null);
  const [formData, setFormData] = useState<Partial<Employee>>({});

  // Filter employees
  const filteredEmployees = employees.filter(emp => {
    const matchesSearch =
      searchQuery === "" ||
      emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.department.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.position.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesDepartment =
      selectedDepartment === "all" || emp.department === selectedDepartment;

    const matchesStatus = selectedStatus === "all" || emp.status === selectedStatus;

    return matchesSearch && matchesDepartment && matchesStatus;
  });

  // Get unique departments
  const departments = Array.from(new Set(employees.map(emp => emp.department)));

  const leaderGroupMap: Record<string, string> = {
    Maintenance: "maintenance_lead",
    Vision: "vision_lead",
    "R&D": "rnd_lead",
  };

  const getLeaderGroupForDepartment = (department?: string) => {
    if (!department) return undefined;
    return leaderGroupMap[department] ?? `${department.toLowerCase().replace(/\s+/g, "_")}_lead`;
  };

  const getSubteamOptions = (department?: string) => {
    if (department === "Maintenance" || department === "Vision") {
      return ["A", "B"];
    }
    if (department === "R&D") {
      return ["A"];
    }
    return ["A", "B"];
  };

  const departmentTeamLeaders = employees.filter(
    (emp) => emp.role === "team_leader" && emp.department === formData.department
  );

  const selectedLeader = departmentTeamLeaders.find((emp) => emp.id === assignedLeaderId);
  const computedLeaderGroup = selectedLeader?.leaderGroup || getLeaderGroupForDepartment(formData.department);

  const resetForm = () => {
    setAssignedLeaderId(null);
    setFormData({
      name: "",
      email: "",
      role: "employee",
      department: "",
      subteam: "A",
      position: "",
      phoneNumber: "",
      hireDate: new Date().toISOString().split("T")[0],
      status: "active",
      ptoBalance: 15,
      sickLeaveBalance: 7,
      address: "",
      employeeNo: "",
      koreanName: "",
      employmentType: "Non-Exempt",
      hourlyRate: 0,
      salary: 0,
      location: "",
      workLocationStartDate: new Date().toISOString().split("T")[0],
      emergencyContact: {
        name: "",
        phone: "",
        relationship: "",
      },
      locationHistory: [],
    });
  };

  const handleAddEmployee = () => {
    if (formData.name && formData.email && formData.department && formData.position) {
      const newEmployee = {
        ...formData,
        team: formData.subteam ?? formData.team,
        subteam: formData.subteam ?? formData.team,
        leaderGroup: computedLeaderGroup,
      } as Omit<Employee, "id">;

      addEmployee(newEmployee);
      setShowAddModal(false);
      resetForm();
    }
  };

  const handleEditEmployee = () => {
    if (selectedEmployee && formData) {
      const updatedEmployee = {
        ...formData,
        team: formData.subteam ?? formData.team,
        subteam: formData.subteam ?? formData.team,
        leaderGroup: computedLeaderGroup,
      } as Partial<Employee>;

      updateEmployee(selectedEmployee.id, updatedEmployee);
      setShowEditModal(false);
      setSelectedEmployee(null);
      resetForm();
    }
  };

  const openEditModal = (employee: Employee) => {
    setSelectedEmployee(employee);
    setFormData({
      ...employee,
      subteam: employee.subteam || employee.team,
      locationHistory: employee.locationHistory || [],
    });
    const leaderForEmployee = employees.find(
      (emp) => emp.role === "team_leader" && emp.leaderGroup === employee.leaderGroup
    );
    setAssignedLeaderId(leaderForEmployee?.id ?? null);
    setShowEditModal(true);
  };

  const openProfileModal = (employee: Employee) => {
    setSelectedEmployee(employee);
    setShowProfileModal(true);
  };

  const handleDeleteEmployee = (id: number) => {
    if (window.confirm("Are you sure you want to delete this employee?")) {
      deleteEmployee(id);
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case "hr_admin":
        return "bg-purple-100 text-purple-700 border-purple-200";
      case "team_leader":
        return "bg-blue-100 text-blue-700 border-blue-200";
      default:
        return "bg-gray-100 text-gray-700 border-gray-200";
    }
  };

  const getStatusBadgeColor = (status: string) => {
    return status === "active"
      ? "bg-green-100 text-green-700 border-green-200"
      : "bg-red-100 text-red-700 border-red-200";
  };

  const getTenure = (startDate?: string) => {
    if (!startDate) return "Not recorded";
    const start = new Date(startDate);
    if (Number.isNaN(start.getTime())) return "Not recorded";
    const now = new Date();
    let months = (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth();
    if (now.getDate() < start.getDate()) months -= 1;
    months = Math.max(0, months);
    const years = Math.floor(months / 12);
    const remainingMonths = months % 12;
    if (years > 0) return `${years} yr${years === 1 ? "" : "s"}${remainingMonths ? ` ${remainingMonths} mo` : ""}`;
    return `${remainingMonths || 0} month${remainingMonths === 1 ? "" : "s"}`;
  };

  const getEmployeeWorkSummary = (employeeId: number, hourlyRate?: number) => {
    const entries = timesheets.filter((entry) => entry.employeeId === employeeId && entry.clockOut);
    const uniqueDays = new Set(entries.map((entry) => new Date(entry.clockIn).toLocaleDateString())).size;
    const totalMinutes = entries.reduce((sum, entry) => sum + (entry.durationMinutes ?? 0), 0);
    const totalHours = totalMinutes / 60;
    return {
      workedDays: uniqueDays,
      totalHours,
      estimatedEarnings: (hourlyRate ?? 0) * totalHours,
      entries,
    };
  };

  const addPreviousLocation = () => {
    setFormData((current) => ({
      ...current,
      locationHistory: [
        ...(current.locationHistory || []),
        { location: "", startDate: "", endDate: "" },
      ],
    }));
  };

  const updatePreviousLocation = (index: number, field: "location" | "startDate" | "endDate", value: string) => {
    setFormData((current) => {
      const history = [...(current.locationHistory || [])];
      history[index] = { ...history[index], [field]: value };
      return { ...current, locationHistory: history };
    });
  };

  const removePreviousLocation = (index: number) => {
    setFormData((current) => ({
      ...current,
      locationHistory: (current.locationHistory || []).filter((_, rowIndex) => rowIndex !== index),
    }));
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <PageHeader
        title="Employee Management"
        description="Manage all employees across departments"
        showBackButton={true}
        actions={
          <button
            onClick={() => {
              resetForm();
              setShowAddModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/30"
          >
            <UserPlus className="w-5 h-5" />
            Add Employee
          </button>
        }
      />

      {/* Stats */}
      {loadError && (
        <div className="mb-4 p-4 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between">
          <div>
            <p className="font-semibold text-red-800">Could not load employees</p>
            <p className="text-sm text-red-600">{loadError}</p>
          </div>
          <div>
            <button
              onClick={() => void reloadEmployees()}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
              <Users className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Total Employees</p>
              <p className="text-2xl font-bold text-gray-900">{employees.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
              <Check className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Active</p>
              <p className="text-2xl font-bold text-gray-900">
                {employees.filter(e => e.status === "active").length}
              </p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
              <Building2 className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Departments</p>
              <p className="text-2xl font-bold text-gray-900">{departments.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
              <AlertCircle className="w-5 h-5 text-orange-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Inactive</p>
              <p className="text-2xl font-bold text-gray-900">
                {employees.filter(e => e.status === "inactive").length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search employees..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={selectedDepartment}
            onChange={e => setSelectedDepartment(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Departments</option>
            {departments.map(dept => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
          <select
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Employee List */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                  Employee
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                  Role
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                  Department
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                  Subteam
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                  Contact
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                  Hire Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredEmployees.map(employee => (
                <tr key={employee.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <div>
                      <p className="font-semibold text-gray-900">{employee.name}</p>
                      <p className="text-sm text-gray-600">{employee.position}</p>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getRoleBadgeColor(
                        employee.role
                      )}`}
                    >
                      {employee.role.replace("_", " ").toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 text-sm text-gray-700">
                      <Building2 className="w-4 h-4 text-gray-400" />
                      {employee.department}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm text-gray-700">
                      {employee.subteam || employee.team || "—"}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm text-gray-700">
                        <Mail className="w-4 h-4 text-gray-400" />
                        {employee.email}
                      </div>
                      {employee.phoneNumber && (
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Phone className="w-4 h-4 text-gray-400" />
                          {employee.phoneNumber}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 text-sm text-gray-700">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      {new Date(employee.hireDate).toLocaleDateString()}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadgeColor(
                        employee.status
                      )}`}
                    >
                      {employee.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEditModal(employee)}
                        className="p-2 hover:bg-blue-100 rounded-lg transition-colors group"
                      >
                        <Edit2 className="w-4 h-4 text-gray-600 group-hover:text-blue-600" />
                      </button>
                      <button
                        onClick={() => handleDeleteEmployee(employee.id)}
                        className="p-2 hover:bg-red-100 rounded-lg transition-colors group"
                      >
                        <Trash2 className="w-4 h-4 text-gray-600 group-hover:text-red-600" />
                      </button>
                      <button
                        onClick={() => openProfileModal(employee)}
                        className="p-2 hover:bg-purple-100 rounded-lg transition-colors group"
                        title="View complete employee profile"
                      >
                        <Eye className="w-4 h-4 text-gray-600 group-hover:text-purple-600" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredEmployees.length === 0 && (
          <div className="p-12 text-center">
            <Users className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 font-medium">No employees found</p>
            <p className="text-sm text-gray-400 mt-1">
              Try adjusting your search or filters
            </p>
          </div>
        )}
      </div>

      {/* Add Employee Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">Add New Employee</h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Basic Information */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Basic Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      value={formData.name || ""}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="John Doe"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Email *
                    </label>
                    <input
                      type="email"
                      value={formData.email || ""}
                      onChange={e => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="john.doe@lsp.llc"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={formData.phoneNumber || ""}
                      onChange={e =>
                        setFormData({ ...formData, phoneNumber: e.target.value })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="+1 (312) 555-0100"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Hire Date *
                    </label>
                    <input
                      type="date"
                      value={formData.hireDate || ""}
                      onChange={e => setFormData({ ...formData, hireDate: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Work Information */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Work Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Department *
                    </label>
                    <select
                      value={formData.department || ""}
                      onChange={e => {
                        const nextDepartment = e.target.value;
                        setFormData({
                          ...formData,
                          department: nextDepartment,
                          subteam: getSubteamOptions(nextDepartment)[0],
                        });
                        setAssignedLeaderId(null);
                      }}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Select department</option>
                      <option value="Maintenance">Maintenance</option>
                      <option value="Vision">Vision</option>
                      <option value="R&D">R&D</option>
                      <option value="Manufacturing">Manufacturing</option>
                      <option value="HR">HR</option>
                      <option value="Operations">Operations</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Subteam *
                    </label>
                    <select
                      value={formData.subteam || formData.team || "A"}
                      onChange={e => setFormData({ ...formData, subteam: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {getSubteamOptions(formData.department).map((team) => (
                        <option key={team} value={team}>Team {team}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Position *
                    </label>
                    <input
                      type="text"
                      value={formData.position || ""}
                      onChange={e => setFormData({ ...formData, position: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Production Worker"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Role *
                    </label>
                    <select
                      value={formData.role || "employee"}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          role: e.target.value as Employee["role"],
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="employee">Employee</option>
                      <option value="team_leader">Team Leader</option>
                      <option value="hr_admin">HR Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Team Leader
                    </label>
                    <select
                      value={assignedLeaderId || ""}
                      onChange={e => setAssignedLeaderId(e.target.value ? parseInt(e.target.value) : null)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Auto derive from department</option>
                      {departmentTeamLeaders.map((leader) => (
                        <option key={leader.id} value={leader.id}>
                          {leader.name} ({leader.department})
                        </option>
                      ))}
                    </select>
                    <p className="text-sm text-gray-500 mt-1">Leader group: {computedLeaderGroup || "None"}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Status *
                    </label>
                    <select
                      value={formData.status || "active"}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          status: e.target.value as Employee["status"],
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      PTO Balance (days)
                    </label>
                    <input
                      type="number"
                      value={formData.ptoBalance || 15}
                      onChange={e =>
                        setFormData({ ...formData, ptoBalance: parseInt(e.target.value) })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Sick Leave Balance (days)
                    </label>
                    <input
                      type="number"
                      value={formData.sickLeaveBalance || 7}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          sickLeaveBalance: parseInt(e.target.value),
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Identification */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Identification</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Employee Number</label>
                    <input type="text" value={formData.employeeNo || ""} onChange={e => setFormData({ ...formData, employeeNo: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="LSP USA-260001" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Korean Name</label>
                    <input type="text" value={formData.koreanName || ""} onChange={e => setFormData({ ...formData, koreanName: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
              </div>

              {/* Employment Information */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Employment Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Employment Type *</label>
                    <select value={formData.employmentType || "Non-Exempt"} onChange={e => setFormData({ ...formData, employmentType: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="Exempt">Exempt</option>
                      <option value="Non-Exempt">Non-Exempt</option>
                      <option value="Contract">Contract</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Hourly Pay Rate ($)</label>
                    <input type="number" min="0" step="0.01" value={formData.hourlyRate ?? 0} onChange={e => setFormData({ ...formData, hourlyRate: parseFloat(e.target.value) || 0 })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Annual Salary ($)</label>
                    <input type="number" min="0" step="0.01" value={formData.salary ?? 0} onChange={e => setFormData({ ...formData, salary: parseFloat(e.target.value) || 0 })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
              </div>

              {/* Location Information */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Location Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Current Work Location *</label>
                    <select value={formData.location || ""} onChange={e => setFormData({ ...formData, location: e.target.value, workLocationStartDate: e.target.value ? (formData.workLocationStartDate || new Date().toISOString().split("T")[0]) : "" })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="">Select location</option>
                      {LOCATIONS.map(location => <option key={location.code} value={location.name}>{location.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Location Start Date</label>
                    <input type="date" value={formData.workLocationStartDate || formData.hireDate || ""} onChange={e => setFormData({ ...formData, workLocationStartDate: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
              </div>

              {/* Address */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Address</h3>
                <input
                  type="text"
                  value={formData.address || ""}
                  onChange={e => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="123 Main St, Chicago, IL 60601"
                />
              </div>

              {/* Emergency Contact */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Emergency Contact</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Name
                    </label>
                    <input
                      type="text"
                      value={formData.emergencyContact?.name || ""}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          emergencyContact: {
                            ...formData.emergencyContact,
                            name: e.target.value,
                            phone: formData.emergencyContact?.phone || "",
                            relationship: formData.emergencyContact?.relationship || "",
                          },
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Jane Doe"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Phone
                    </label>
                    <input
                      type="tel"
                      value={formData.emergencyContact?.phone || ""}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          emergencyContact: {
                            ...formData.emergencyContact,
                            name: formData.emergencyContact?.name || "",
                            phone: e.target.value,
                            relationship: formData.emergencyContact?.relationship || "",
                          },
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="+1 (312) 555-0199"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Relationship
                    </label>
                    <input
                      type="text"
                      value={formData.emergencyContact?.relationship || ""}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          emergencyContact: {
                            ...formData.emergencyContact,
                            name: formData.emergencyContact?.name || "",
                            phone: formData.emergencyContact?.phone || "",
                            relationship: e.target.value,
                          },
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Spouse"
                    />
                  </div>
                </div>
              </div>

              {/* Previous Work Locations */}
              <div>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-gray-900">Previous Work Locations</h3>
                  <button type="button" onClick={addPreviousLocation} className="rounded-lg border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">+ Add Location</button>
                </div>
                <div className="space-y-3">
                  {(formData.locationHistory || []).map((history, index) => (
                    <div key={`${index}-${history.location}`} className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 p-3 md:grid-cols-[1fr_150px_150px_auto]">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600">Previous Location</label>
                        <select value={history.location} onChange={e => updatePreviousLocation(index, "location", e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2">
                          <option value="">Select location</option>
                          {LOCATIONS.map(location => <option key={location.code} value={location.name}>{location.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600">Start Date</label>
                        <input type="date" value={history.startDate || ""} onChange={e => updatePreviousLocation(index, "startDate", e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2" />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600">End Date</label>
                        <input type="date" value={history.endDate || ""} onChange={e => updatePreviousLocation(index, "endDate", e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2" />
                      </div>
                      <button type="button" onClick={() => removePreviousLocation(index)} className="mt-5 h-10 rounded-lg px-3 text-red-600 hover:bg-red-50" title="Remove location"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                  {!(formData.locationHistory || []).length && <p className="rounded-lg border border-dashed border-gray-300 p-4 text-sm text-gray-500">No previous locations added.</p>}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
                <button
                  onClick={() => setShowAddModal(false)}
                  className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddEmployee}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/30"
                >
                  Add Employee
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Employee Modal */}
      {showEditModal && selectedEmployee && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">Edit Employee</h2>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setSelectedEmployee(null);
                  resetForm();
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Basic Information */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Basic Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      value={formData.name || ""}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Email *
                    </label>
                    <input
                      type="email"
                      value={formData.email || ""}
                      onChange={e => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={formData.phoneNumber || ""}
                      onChange={e =>
                        setFormData({ ...formData, phoneNumber: e.target.value })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Hire Date *
                    </label>
                    <input
                      type="date"
                      value={formData.hireDate || ""}
                      onChange={e => setFormData({ ...formData, hireDate: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Work Information */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Work Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Department *
                    </label>
                    <select
                      value={formData.department || ""}
                      onChange={e => {
                        const nextDepartment = e.target.value;
                        setFormData({
                          ...formData,
                          department: nextDepartment,
                          subteam: getSubteamOptions(nextDepartment)[0],
                        });
                        setAssignedLeaderId(null);
                      }}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Select department</option>
                      <option value="Maintenance">Maintenance</option>
                      <option value="Vision">Vision</option>
                      <option value="R&D">R&D</option>
                      <option value="Manufacturing">Manufacturing</option>
                      <option value="HR">HR</option>
                      <option value="Operations">Operations</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Subteam *
                    </label>
                    <select
                      value={formData.subteam || formData.team || "A"}
                      onChange={e => setFormData({ ...formData, subteam: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {getSubteamOptions(formData.department).map((team) => (
                        <option key={team} value={team}>Team {team}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Position *
                    </label>
                    <input
                      type="text"
                      value={formData.position || ""}
                      onChange={e => setFormData({ ...formData, position: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Role *
                    </label>
                    <select
                      value={formData.role || "employee"}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          role: e.target.value as Employee["role"],
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="employee">Employee</option>
                      <option value="team_leader">Team Leader</option>
                      <option value="hr_admin">HR Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Team Leader
                    </label>
                    <select
                      value={assignedLeaderId || ""}
                      onChange={e => setAssignedLeaderId(e.target.value ? parseInt(e.target.value) : null)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Auto derive from department</option>
                      {departmentTeamLeaders.map((leader) => (
                        <option key={leader.id} value={leader.id}>
                          {leader.name} ({leader.department})
                        </option>
                      ))}
                    </select>
                    <p className="text-sm text-gray-500 mt-1">Leader group: {computedLeaderGroup || "None"}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Status *
                    </label>
                    <select
                      value={formData.status || "active"}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          status: e.target.value as Employee["status"],
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      PTO Balance (days)
                    </label>
                    <input
                      type="number"
                      value={formData.ptoBalance || 15}
                      onChange={e =>
                        setFormData({ ...formData, ptoBalance: parseInt(e.target.value) })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Sick Leave Balance (days)
                    </label>
                    <input
                      type="number"
                      value={formData.sickLeaveBalance || 7}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          sickLeaveBalance: parseInt(e.target.value),
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Identification */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Identification</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Employee Number</label>
                    <input type="text" value={formData.employeeNo || ""} onChange={e => setFormData({ ...formData, employeeNo: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="LSP USA-260001" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Korean Name</label>
                    <input type="text" value={formData.koreanName || ""} onChange={e => setFormData({ ...formData, koreanName: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
              </div>

              {/* Employment Information */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Employment Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Employment Type *</label>
                    <select value={formData.employmentType || "Non-Exempt"} onChange={e => setFormData({ ...formData, employmentType: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="Exempt">Exempt</option>
                      <option value="Non-Exempt">Non-Exempt</option>
                      <option value="Contract">Contract</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Hourly Pay Rate ($)</label>
                    <input type="number" min="0" step="0.01" value={formData.hourlyRate ?? 0} onChange={e => setFormData({ ...formData, hourlyRate: parseFloat(e.target.value) || 0 })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Annual Salary ($)</label>
                    <input type="number" min="0" step="0.01" value={formData.salary ?? 0} onChange={e => setFormData({ ...formData, salary: parseFloat(e.target.value) || 0 })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
              </div>

              {/* Location Information */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Location Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Current Work Location *</label>
                    <select value={formData.location || ""} onChange={e => setFormData({ ...formData, location: e.target.value, workLocationStartDate: e.target.value ? (formData.workLocationStartDate || new Date().toISOString().split("T")[0]) : "" })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="">Select location</option>
                      {LOCATIONS.map(location => <option key={location.code} value={location.name}>{location.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Location Start Date</label>
                    <input type="date" value={formData.workLocationStartDate || formData.hireDate || ""} onChange={e => setFormData({ ...formData, workLocationStartDate: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
              </div>

              {/* Address */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Address</h3>
                <input
                  type="text"
                  value={formData.address || ""}
                  onChange={e => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="123 Main St, Chicago, IL 60601"
                />
              </div>

              {/* Emergency Contact */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Emergency Contact</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Name
                    </label>
                    <input
                      type="text"
                      value={formData.emergencyContact?.name || ""}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          emergencyContact: {
                            ...formData.emergencyContact,
                            name: e.target.value,
                            phone: formData.emergencyContact?.phone || "",
                            relationship: formData.emergencyContact?.relationship || "",
                          },
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Jane Doe"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Phone
                    </label>
                    <input
                      type="tel"
                      value={formData.emergencyContact?.phone || ""}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          emergencyContact: {
                            ...formData.emergencyContact,
                            name: formData.emergencyContact?.name || "",
                            phone: e.target.value,
                            relationship: formData.emergencyContact?.relationship || "",
                          },
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="+1 (312) 555-0199"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Relationship
                    </label>
                    <input
                      type="text"
                      value={formData.emergencyContact?.relationship || ""}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          emergencyContact: {
                            ...formData.emergencyContact,
                            name: formData.emergencyContact?.name || "",
                            phone: formData.emergencyContact?.phone || "",
                            relationship: e.target.value,
                          },
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Spouse"
                    />
                  </div>
                </div>
              </div>

              {/* Previous Work Locations */}
              <div>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-gray-900">Previous Work Locations</h3>
                  <button type="button" onClick={addPreviousLocation} className="rounded-lg border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">+ Add Location</button>
                </div>
                <div className="space-y-3">
                  {(formData.locationHistory || []).map((history, index) => (
                    <div key={`${index}-${history.location}`} className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 p-3 md:grid-cols-[1fr_150px_150px_auto]">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600">Previous Location</label>
                        <select value={history.location} onChange={e => updatePreviousLocation(index, "location", e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2">
                          <option value="">Select location</option>
                          {LOCATIONS.map(location => <option key={location.code} value={location.name}>{location.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600">Start Date</label>
                        <input type="date" value={history.startDate || ""} onChange={e => updatePreviousLocation(index, "startDate", e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2" />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600">End Date</label>
                        <input type="date" value={history.endDate || ""} onChange={e => updatePreviousLocation(index, "endDate", e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2" />
                      </div>
                      <button type="button" onClick={() => removePreviousLocation(index)} className="mt-5 h-10 rounded-lg px-3 text-red-600 hover:bg-red-50" title="Remove location"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                  {!(formData.locationHistory || []).length && <p className="rounded-lg border border-dashed border-gray-300 p-4 text-sm text-gray-500">No previous locations added.</p>}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
                <button
                  onClick={() => setShowEditModal(false)}
                  className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleEditEmployee}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/30"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Profile Modal */}
      {showProfileModal && selectedEmployee && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">Employee Profile</h2>
              <button
                onClick={() => {
                  setShowProfileModal(false);
                  setSelectedEmployee(null);
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Basic Information */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Basic Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Full Name</p>
                    <p className="text-lg text-gray-900">{selectedEmployee.name}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Email</p>
                    <p className="text-lg text-gray-900">{selectedEmployee.email}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Phone Number</p>
                    <p className="text-lg text-gray-900">{selectedEmployee.phoneNumber || "—"}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Hire Date</p>
                    <p className="text-lg text-gray-900">
                      {new Date(selectedEmployee.hireDate).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Department</p>
                    <p className="text-lg text-gray-900">{selectedEmployee.department}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Subteam</p>
                    <p className="text-lg text-gray-900">
                      {selectedEmployee.subteam || selectedEmployee.team || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Position</p>
                    <p className="text-lg text-gray-900">{selectedEmployee.position}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Role</p>
                    <p className="text-lg text-gray-900">
                      {selectedEmployee.role.replace("_", " ").toUpperCase()}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Status</p>
                    <p className="text-lg text-gray-900">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadgeColor(
                          selectedEmployee.status
                        )}`}
                      >
                        {selectedEmployee.status.toUpperCase()}
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">PTO Balance</p>
                    <p className="text-lg text-gray-900">
                      {selectedEmployee.ptoBalance} day{selectedEmployee.ptoBalance !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Sick Leave Balance</p>
                    <p className="text-lg text-gray-900">
                      {selectedEmployee.sickLeaveBalance} day{selectedEmployee.sickLeaveBalance !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Address</p>
                    <p className="text-lg text-gray-900">{selectedEmployee.address || "—"}</p>
                  </div>
                </div>
              </div>

              {/* Tenure and Work Summary */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Tenure and Work Summary</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Tenure</p>
                    <p className="text-lg text-gray-900">
                      {getTenure(selectedEmployee.hireDate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Worked Days</p>
                    <p className="text-lg text-gray-900">
                      {getEmployeeWorkSummary(selectedEmployee.id).workedDays} day
                      {getEmployeeWorkSummary(selectedEmployee.id).workedDays !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Total Hours</p>
                    <p className="text-lg text-gray-900">
                      {getEmployeeWorkSummary(selectedEmployee.id).totalHours.toFixed(2)} hour
                      {getEmployeeWorkSummary(selectedEmployee.id).totalHours !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Estimated Earnings</p>
                    <p className="text-lg text-gray-900">
                      ${getEmployeeWorkSummary(selectedEmployee.id, selectedEmployee.hourlyRate).estimatedEarnings.toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Pay Information */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Pay Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Hourly Pay Rate</p>
                    <p className="text-lg font-semibold text-gray-900">${(selectedEmployee.hourlyRate ?? 0).toFixed(2)} / hour</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Salary</p>
                    <p className="text-lg font-semibold text-gray-900">${(selectedEmployee.salary ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}</p>
                  </div>
                </div>
              </div>

              {/* Emergency Contact */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Emergency Contact</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Name</p>
                    <p className="text-lg text-gray-900">
                      {selectedEmployee.emergencyContact?.name || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Phone</p>
                    <p className="text-lg text-gray-900">
                      {selectedEmployee.emergencyContact?.phone || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Relationship</p>
                    <p className="text-lg text-gray-900">
                      {selectedEmployee.emergencyContact?.relationship || "—"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Current Location and Tenure */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Location Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Current Location</p>
                    <p className="text-lg text-gray-900">{selectedEmployee.location || "—"}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Time at Current Location</p>
                    <p className="text-lg text-gray-900">{getTenure(selectedEmployee.workLocationStartDate || selectedEmployee.hireDate)}</p>
                  </div>
                </div>
              </div>

              {/* Location History */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Location History</h3>
                {selectedEmployee.locationHistory?.length ? (
                  <div className="space-y-2">
                    {selectedEmployee.locationHistory.map((history, index) => (
                      <div key={`${history.location}-${history.startDate}-${index}`} className="flex items-center justify-between rounded-lg border border-gray-200 p-3">
                        <div>
                          <p className="font-medium text-gray-900">{history.location}</p>
                          <p className="text-sm text-gray-500">{new Date(history.startDate).toLocaleDateString()} — {history.endDate ? new Date(history.endDate).toLocaleDateString() : "Present"}</p>
                        </div>
                        <span className="text-sm font-medium text-gray-700">{getTenure(history.startDate)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">Previous locations: {selectedEmployee.previousLocations?.join(", ") || "None recorded"}</p>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
                <button
                  onClick={() => {
                    setShowProfileModal(false);
                    setSelectedEmployee(null);
                  }}
                  className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
