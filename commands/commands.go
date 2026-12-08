package commands

import (
	"context"
	"fmt"

	laravel "go.laravel.com"
	"go.laravel.com/console"

	"app/actions"
)

var All = []laravel.Command{
	&AutoSubmitExams{},
}

type AutoSubmitExams struct{}

func (*AutoSubmitExams) Name() string { return "exams:auto-submit" }
func (*AutoSubmitExams) Description() string {
	return "Otomatis mengumpulkan sesi ujian mahasiswa yang waktunya sudah habis"
}

func (*AutoSubmitExams) Run(ctx context.Context, c *console.Console) error {
	count, err := actions.AutoSubmitExpiredAttempts(ctx)
	if err != nil {
		return err
	}
	c.Line(fmt.Sprintf("%d sesi ujian kedaluwarsa berhasil dikumpulkan otomatis.", count))
	return nil
}
