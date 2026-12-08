package models

import "time"

type Class struct {
	ID           int64     `json:"id"`
	Code         string    `json:"code"`
	Name         string    `json:"name"`
	Prodi        string    `json:"prodi"`
	AcademicYear string    `json:"academic_year"`
	Semester     string    `json:"semester"`
	AdvisorID    *int64    `json:"advisor_id"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

func (Class) TableName() string { return "classes" }

type Course struct {
	ID         int64     `json:"id"`
	Code       string    `json:"code"`
	Name       string    `json:"name"`
	LecturerID *int64    `json:"lecturer_id"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}

type CourseClass struct {
	ID         int64     `json:"id"`
	CourseID   int64     `json:"course_id"`
	ClassID    int64     `json:"class_id"`
	LecturerID *int64    `json:"lecturer_id"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}

func (CourseClass) TableName() string { return "course_classes" }

type Notification struct {
	ID        int64     `json:"id"`
	UserID    int64     `json:"user_id"`
	Title     string    `json:"title"`
	Message   string    `json:"message"`
	ActionURL *string   `json:"action_url" db:"action_url"`
	IsRead    bool      `json:"is_read" db:",default"`
	CreatedAt time.Time `json:"created_at"`
}
