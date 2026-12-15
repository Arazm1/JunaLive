package com.junalive.demo.dto.admin;

import com.junalive.demo.entity.User;

/** A user as the admin panel sees it. Never carries the password. */
public record AdminUserDTO(
    Integer id,
    String username,
    String email,
    String role,
    String stationCode
) {
    public static AdminUserDTO from(User user) {
        return new AdminUserDTO(
            user.getId(),
            user.getUsername(),
            user.getEmail(),
            user.getRole(),
            user.getStationCode()
        );
    }
}
