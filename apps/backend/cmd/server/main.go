package main

import (
	"context"
	"log"

	"github.com/tdvorak/grille/apps/backend/internal/app"
)

func main() {
	application, err := app.Bootstrap(context.Background())
	if err != nil {
		log.Fatal(err)
	}
	defer func() { _ = application.Close() }()

	if err := application.Run(); err != nil {
		log.Fatal(err)
	}
}
