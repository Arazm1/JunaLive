package com.junalive.demo.dto.admin;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Body for creating or updating a user.
 * The password is required when creating. When updating, leave it empty to keep the old one.
 */
public record AdminUserRequest(
    @NotBlank @Size(max = 50) String username,
    @NotBlank @Email @Size(max = 50) String email,
    @Size(max = 100) String password,
    @NotBlank @Pattern(regexp = "GUARD|ADMIN", message = "must be GUARD or ADMIN") String role,
    @NotBlank @Size(max = 10) String stationCode
) {}
