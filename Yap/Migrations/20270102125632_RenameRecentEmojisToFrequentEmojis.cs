using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Yap.Migrations;

/// <inheritdoc />
public partial class _20270102125632_RenameRecentEmojisToFrequentEmojis : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.RenameColumn(
            name: "RecentEmojis",
            table: "Users",
            newName: "FrequentEmojis");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.RenameColumn(
            name: "FrequentEmojis",
            table: "Users",
            newName: "RecentEmojis");
    }
}
