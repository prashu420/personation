"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { User, Department } from "../types/types";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/24/outline";

interface RegionType {
  id: number;
  name: string;
  department_id: number;
}

interface FormData extends Omit<User, "id" | "department_name" | "region_name"> {
  id?: number;
  username: string;
  password: string;
}

export default function UserManagement() {
  const { data: session } = useSession();
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [regions, setRegions] = useState<RegionType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState<FormData>({
    username: "",
    email: "",
    password: "",
    role: "salesperson",
    department_id: null,
    region_id: null,
    is_active: true,
  });
  const [selectedDepartment, setSelectedDepartment] = useState<number | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<number | null>(null);
  const [filteredRegions, setFilteredRegions] = useState<RegionType[]>([]);

  // Region creation modal state
  const [isRegionModalOpen, setIsRegionModalOpen] = useState(false);
  const [newRegionData, setNewRegionData] = useState({
    name: "",
    department_id: 1
  });
  const [formPasswordVisible, setFormPasswordVisible] = useState(false);

  // Helper function to get role display label
  const getRoleDisplayLabel = (role: string) => {
    switch (role) {
      case 'salesperson':
        return 'Team Member';
      case 'sub_admin':
        return 'Manager';
      case 'admin':
        return 'Regional Head';
      case 'super_admin':
        return 'Super Admin';
      default:
        return role;
    }
  };

  useEffect(() => {
    fetchData();
    
    // Add global styles for select dropdowns
    const style = document.createElement('style');
    style.innerHTML = `
      select option {
        color: black !important;
        background-color: white !important;
      }
    `;
    document.head.appendChild(style);
    
    return () => {
      document.head.removeChild(style);
    };
  }, []);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, departmentsRes, regionsRes] = await Promise.all([
        fetch("/api/users"),
        fetch("/api/departments"),
        fetch("/api/regions"),
      ]);

      if (!usersRes.ok || !departmentsRes.ok || !regionsRes.ok) {
        throw new Error("Failed to fetch data");
      }

      const [usersData, departmentsData, regionsData] = await Promise.all([
        usersRes.json(),
        departmentsRes.json(),
        regionsRes.json(),
      ]);

      // Map the user data to match our User interface
      const mappedUsers = usersData.users.map((user: any) => ({
        id: user.id,
        username: user.username,
        name: user.name || user.username, // Fallback to username if name is not available
        email: user.email,
        role: user.role,
        department_id: user.department_id,
        region_id: user.region_id,
        department_name: user.department_name,
        region_name: user.region_name,
        is_active: user.is_active,
      }));

      // Map department data to match our interface
      const mappedDepartments = departmentsData.map((dept: any) => ({
        id: dept.id,
        name: dept.department_name // Map department_name to name
      }));

      // Use mapped departments or fallback to hardcoded
      const departmentsList = mappedDepartments?.length ? mappedDepartments : [
        { id: 1, name: "Sales" },
        { id: 2, name: "Marketing" },
        { id: 3, name: "Operations" },
        { id: 4, name: "Finance" },
        { id: 5, name: "HR" }
      ];

      // Use regions from database
      const regionsList = regionsData || [];

      setUsers(mappedUsers);
      setDepartments(departmentsList);
      setRegions(regionsList);

      // Always show all regions
      setFilteredRegions(regionsList);
    } catch (err) {
      console.error("Error fetching data:", err);
      setError("Failed to load data");
      
      // Set hardcoded data even in case of error
      const hardcodedDepts = [
        { id: 1, name: "Sales" },
        { id: 2, name: "Marketing" },
        { id: 3, name: "Operations" },
        { id: 4, name: "Finance" },
        { id: 5, name: "HR" }
      ];
      
      setDepartments(hardcodedDepts);
      
      // Use empty regions in error case - will be populated when user selects department
      setRegions([]);
      setFilteredRegions([]);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      username: "",
      email: "",
      password: "",
      role: "salesperson",
      department_id: null,
      region_id: null,
      is_active: true,
    });
    // Don't clear filtered regions - keep showing all regions
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await fetch("/api/users", {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...formData,
          id: editingId || undefined,
          department_id: formData.department_id || null,
          region_id: formData.region_id || null,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to save user");
      }

      resetForm();
      setIsModalOpen(false);
      setEditingId(null);
      fetchData();
    } catch (error) {
      console.error("Error saving user:", error);
      setError(error instanceof Error ? error.message : "Failed to save user");
    }
  };

  const handleEdit = (user: User) => {
    setEditingId(user.id);
    setFormData({
      username: user.username,
      email: user.email,
      password: "", // Clear password when editing
      role: user.role,
      department_id: user.department_id,
      region_id: user.region_id,
      is_active: user.is_active,
    });

    // Always show all regions when editing
    setFilteredRegions(regions);

    setIsModalOpen(true);
  };

  const handleDelete = async (userId: number) => {
    if (!confirm("Are you sure you want to delete this user? This will also delete all presentations and data associated with this user.")) return;

    try {
      const response = await fetch(`/api/users/${userId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to delete user");
      }

      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    }
  };

  const handleCreateRegion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await fetch("/api/regions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          region_name: newRegionData.name,
          department_id: newRegionData.department_id
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to create region");
      }

      // Reset form and close modal
      setNewRegionData({ name: "", department_id: 1 });
      setIsRegionModalOpen(false);

      // Refresh data to show new region
      fetchData();
    } catch (error) {
      console.error("Error creating region:", error);
      setError(error instanceof Error ? error.message : "Failed to create region");
    }
  };

  const handleDepartmentChange = (deptId: number) => {
    // If the department is already selected, unselect it
    const newDeptId = formData.department_id === deptId ? null : deptId;

    setFormData(prev => ({
      ...prev,
      department_id: newDeptId,
      region_id: null // Reset region when department changes
    }));

    // Always show ALL regions regardless of department selection
    setFilteredRegions(regions);
  };

  const handleRegionChange = (regionId: number) => {
    // If the region is already selected, unselect it
    const newRegionId = formData.region_id === regionId ? null : regionId;
    
    setFormData(prev => ({
      ...prev,
      region_id: newRegionId
    }));
  };

  // Update the initial data loading useEffect
  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const [usersRes, departmentsRes, regionsRes] = await Promise.all([
          fetch("/api/users"),
          fetch("/api/departments"),
          fetch("/api/regions"),
        ]);

        if (!usersRes.ok || !departmentsRes.ok || !regionsRes.ok) {
          throw new Error("Failed to fetch data");
        }

        const [usersData, departmentsData, regionsData] = await Promise.all([
          usersRes.json(),
          departmentsRes.json(),
          regionsRes.json(),
        ]);

        // Ensure departments data is available
        const hardcodedDepts = [
          { id: 1, name: "Sales" },
          { id: 2, name: "Marketing" },
          { id: 3, name: "Operations" },
          { id: 4, name: "Finance" },
          { id: 5, name: "HR" }
        ];
        
        const departmentsList = departmentsData?.length ? departmentsData : hardcodedDepts;

        // Use regions from database
        const regionsList = regionsData || [];

        setUsers(usersData.users || []);
        setDepartments(departmentsList);
        setRegions(regionsList);

        // Always show all regions
        setFilteredRegions(regionsList);
      } catch (err) {
        console.error("Error loading data:", err);
        setError("Failed to load data");
        
        // Set hardcoded data even in case of error
        const hardcodedDepts = [
          { id: 1, name: "Sales" },
          { id: 2, name: "Marketing" },
          { id: 3, name: "Operations" },
          { id: 4, name: "Finance" },
          { id: 5, name: "HR" }
        ];
        
        // Use empty regions in error case - will be populated when user selects department
        setDepartments(hardcodedDepts);
        setRegions([]);
        setFilteredRegions([]);
      } finally {
        setLoading(false);
      }
    };

    loadInitialData();
  }, [formData.department_id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
          <p className="text-gray-600">Loading users...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="bg-red-50 text-red-700 p-4 rounded-md">
          <h3 className="text-lg font-medium">Error loading users</h3>
          <p>{error}</p>
          <button 
            onClick={fetchData}
            className="mt-4 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900">Manage Users</h2>
        <div className="flex space-x-3">
          <button
            onClick={() => {
              setNewRegionData({ name: "", department_id: 1 });
              setIsRegionModalOpen(true);
            }}
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
          >
            Add Region
          </button>
          <button
            onClick={() => {
              setEditingId(null);
              resetForm();
              setFilteredRegions(regions); // Show all regions for new user
              setIsModalOpen(true);
            }}
            className="px-4 py-2 bg-[#f5a623] text-white rounded-md hover:bg-[#d48c1c]"
          >
            Add User
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-md">{error}</div>
      )}

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Sr No
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Username
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Email
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Role
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Department
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Region
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {users.map((user, index) => (
              <tr key={user.id}>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {index + 1}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {user.username}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {user.email}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  <span className="px-2 py-1 text-xs font-medium rounded-full bg-[#f5a623]/20 text-[#f5a623]">
                    {getRoleDisplayLabel(user.role)}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {user.department_name || "-"}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {user.region_name || "-"}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  <span
                    className={`px-2 py-1 text-xs font-medium rounded-full ${
                      user.is_active
                        ? "bg-green-100 text-green-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {user.is_active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  <button
                    onClick={() => handleEdit(user)}
                    className="text-[#f5a623] hover:text-[#d48c1c] mr-4"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(user.id)}
                    className="text-red-600 hover:text-red-900"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full overflow-visible">
            <h3 className="text-lg font-medium text-gray-900 mb-4">
              {editingId ? "Edit User" : "Add User"}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Username
                </label>
                <input
                  type="text"
                  value={formData.username}
                  onChange={(e) =>
                    setFormData({ ...formData, username: e.target.value })
                  }
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Email
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Password {editingId && "(Leave blank to keep current password)"}
                </label>
                <div className="mt-1 relative">
                  <input
                    type={formPasswordVisible ? "text" : "password"}
                    value={formData.password}
                    onChange={(e) =>
                      setFormData({ ...formData, password: e.target.value })
                    }
                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                    required={!editingId}
                    placeholder={editingId ? "••••••••" : "Enter password"}
                  />
                  <button
                    type="button"
                    onClick={() => setFormPasswordVisible(prev => !prev)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#f5a623] hover:text-[#d48c1c]"
                  >
                    {formPasswordVisible ? (
                      <EyeSlashIcon className="h-4 w-4" />
                    ) : (
                      <EyeIcon className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {editingId && (
                  <p className="mt-1 text-sm text-gray-500">
                    Only fill this field if you want to change the user's password
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Role
                </label>
                <select
                  value={formData.role}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      role: e.target.value as User["role"],
                    })
                  }
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                  required
                >
                  <option value="salesperson">Team Member</option>
                  <option value="sub_admin">Manager</option>
                  <option value="admin">Regional Head</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Department
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {departments.map((dept) => (
                    <div key={dept.id} className="flex items-center">
                      <input
                        type="checkbox"
                        id={`dept-${dept.id}`}
                        checked={formData.department_id === dept.id}
                        onChange={() => handleDepartmentChange(dept.id)}
                        className="h-4 w-4 text-[#f5a623] focus:ring-[#f5a623] border-gray-300 rounded"
                      />
                      <label htmlFor={`dept-${dept.id}`} className="ml-2 block text-sm text-gray-900">
                        {dept.name}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Region
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {regions.map((region) => (
                    <div key={region.id} className="flex items-center">
                      <input
                        type="checkbox"
                        id={`region-${region.id}`}
                        checked={formData.region_id === region.id}
                        onChange={() => handleRegionChange(region.id)}
                        className="h-4 w-4 text-[#f5a623] focus:ring-[#f5a623] border-gray-300 rounded"
                      />
                      <label
                        htmlFor={`region-${region.id}`}
                        className="ml-2 block text-sm text-gray-900"
                      >
                        {region.name}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex items-center">
                <input
                  type="checkbox"
                  checked={formData.is_active}
                  onChange={(e) =>
                    setFormData({ ...formData, is_active: e.target.checked })
                  }
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label className="ml-2 block text-sm text-gray-900">
                  Active
                </label>
              </div>
              <div className="flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setEditingId(null);
                  }}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#f5a623] rounded-md hover:bg-[#d48c1c]"
                >
                  {editingId ? "Update" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Region Creation Modal */}
      {isRegionModalOpen && (
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-medium text-gray-900 mb-4">
              Add New Region
            </h3>
            <form onSubmit={handleCreateRegion} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Region Name
                </label>
                <input
                  type="text"
                  value={newRegionData.name}
                  onChange={(e) => setNewRegionData(prev => ({ ...prev, name: e.target.value }))}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-[#f5a623] focus:border-[#f5a623]"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Department
                </label>
                <select
                  value={newRegionData.department_id}
                  onChange={(e) => setNewRegionData(prev => ({ ...prev, department_id: parseInt(e.target.value) }))}
                  className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-[#f5a623] focus:border-[#f5a623]"
                >
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsRegionModalOpen(false);
                    setNewRegionData({ name: "", department_id: 1 });
                  }}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700"
                >
                  Create Region
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}