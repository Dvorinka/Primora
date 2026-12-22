package config

import (
	"os"
	"testing"
)

func TestAdoptLegacyEnv(t *testing.T) {
	t.Setenv("PRIMORA_ENCRYPTION_KEY", "old")
	t.Setenv("GRILLE_ENCRYPTION_KEY", "")
	t.Setenv("PRIMORA_MANAGED", "true")
	t.Setenv("GRILLE_MANAGED", "false")

	adoptLegacyEnv()

	if got := os.Getenv("GRILLE_ENCRYPTION_KEY"); got != "old" {
		t.Errorf("legacy key not adopted: %q", got)
	}
	if got := os.Getenv("GRILLE_MANAGED"); got != "false" {
		t.Errorf("explicit value overwritten: %q", got)
	}
}
