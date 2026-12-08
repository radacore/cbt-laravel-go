package models

const (
	RoleSuperadmin = "superadmin"
	RoleDosen      = "dosen"
	RoleMahasiswa  = "mahasiswa"
)

type Role struct {
	ID    int64  `json:"id"`
	Name  string `json:"name"`
	Label string `json:"label"`
}

var AllRoles = []Role{
	{Name: RoleSuperadmin, Label: "Superadmin"},
	{Name: RoleDosen, Label: "Dosen Pengampu"},
	{Name: RoleMahasiswa, Label: "Mahasiswa"},
}

func RoleLabel(name string) string {
	switch name {
	case RoleSuperadmin:
		return "Superadmin"
	case RoleDosen:
		return "Dosen Pengampu"
	case RoleMahasiswa:
		return "Mahasiswa"
	default:
		return name
	}
}
